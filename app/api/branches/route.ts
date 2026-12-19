import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { ensureCampusBranchNames } from "@/lib/branchSync";
import { getServerSession, hashPassword } from "@/lib/auth";
import { normalizeIdentifier } from "@/lib/utils";
import {
  computeBranchStatus,
  formatOpenHoursRange,
  isValidHHmm,
} from "@/lib/istTime";
import { notifyRoles } from "@/services/notificationService";
import { getSystemSettings } from "@/services/settingsService";

export const dynamic = "force-dynamic";

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function enrichBranch<
  T extends {
    isOpen: boolean;
    openTime: string;
    closeTime: string;
    openHours: string;
  }
>(branch: T) {
  return {
    ...branch,
    ...computeBranchStatus(branch),
  };
}

export async function GET() {
  try {
    await ensureCampusBranchNames();
    const session = await getServerSession();

    if (session?.role === "CANTEEN_MANAGER" || session?.role === "CAFETERIA_STAFF") {
      if (!session.branchId) {
        return NextResponse.json({ branches: [] });
      }
      const branches = await prisma.branch.findMany({
        where: { id: session.branchId },
        include: {
          _count: {
            select: {
              menuItems: { where: { isArchived: false } },
              orders: true,
              tables: true,
              reviews: { where: { targetType: "BRANCH" } },
            },
          },
          ...(session.role === "CANTEEN_MANAGER"
            ? {
                managers: {
                  where: { accountType: "CAFETERIA_STAFF" },
                  select: {
                    id: true,
                    name: true,
                    email: true,
                    phone: true,
                    studentOrStaffId: true,
                  },
                },
              }
            : {}),
        },
      });
      return NextResponse.json({ branches: branches.map(enrichBranch) });
    }

    if (session?.role === "ADMIN") {
      const branches = await prisma.branch.findMany({
        orderBy: [{ isOpen: "desc" }, { createdAt: "desc" }],
        include: {
          _count: {
            select: {
              menuItems: { where: { isArchived: false } },
              orders: true,
              tables: true,
              reviews: { where: { targetType: "BRANCH" } },
            },
          },
          managers: {
            where: { accountType: "CANTEEN_MANAGER" },
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              studentOrStaffId: true,
            },
          },
        },
      });
      return NextResponse.json({ branches: branches.map(enrichBranch) });
    }

    const branches = await prisma.branch.findMany({
      orderBy: [{ isOpen: "desc" }, { createdAt: "desc" }],
      include: {
        _count: {
          select: {
            menuItems: { where: { isArchived: false } },
            orders: true,
            reviews: { where: { targetType: "BRANCH" } },
          },
        },
      },
    });
    return NextResponse.json({ branches: branches.map(enrichBranch) });
  } catch (error) {
    console.error("GET /api/branches error:", error);
    return NextResponse.json({ error: "Failed to load branches." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admins can add canteen branches." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const name = String(body?.name ?? "").trim();
    const location = String(body?.location ?? "").trim();
    const managerEmailRaw = String(body?.managerEmail ?? "").trim();
    const managerPassword = String(body?.managerPassword ?? "");
    const managerNameRaw = String(body?.managerName ?? "").trim();
    const managerPhoneRaw = String(body?.managerPhone ?? "").trim();

    const openTime = String(body?.openTime || "08:00").trim();
    const closeTime = String(body?.closeTime || "21:00").trim();
    if (!isValidHHmm(openTime) || !isValidHHmm(closeTime)) {
      return NextResponse.json(
        { error: "Opening and closing times must be in HH:mm format (IST)." },
        { status: 400 }
      );
    }

    if (!name || !location) {
      return NextResponse.json(
        { error: "Canteen name and location are required." },
        { status: 400 }
      );
    }

    if (!managerEmailRaw || !managerPassword) {
      return NextResponse.json(
        { error: "Canteen email ID and password are required." },
        { status: 400 }
      );
    }

    const emailCheck = normalizeIdentifier(managerEmailRaw, "email");
    if (!emailCheck.valid) {
      return NextResponse.json({ error: emailCheck.error }, { status: 400 });
    }

    if (managerPassword.length < 6) {
      return NextResponse.json(
        { error: "Canteen password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    let normalizedPhone: string | null = null;
    if (managerPhoneRaw) {
      const phoneCheck = normalizeIdentifier(managerPhoneRaw, "phone");
      if (!phoneCheck.valid) {
        return NextResponse.json({ error: phoneCheck.error }, { status: 400 });
      }
      normalizedPhone = phoneCheck.normalized;
    }

    const existingAccount = await prisma.customer.findFirst({
      where: {
        OR: [
          { email: emailCheck.normalized },
          ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
        ],
      },
    });

    if (existingAccount) {
      return NextResponse.json(
        {
          error:
            "This email ID or mobile number is already registered to another account.",
        },
        { status: 400 }
      );
    }

    const baseSlug = slugify(name) || `canteen-${Date.now()}`;
    const existingSlug = await prisma.branch.findUnique({ where: { slug: baseSlug } });
    const slug = existingSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;
    const managerName = managerNameRaw || `${name} Manager`;
    const managerCode = `MGR-${crypto.randomInt(100000, 999999)}`;
    const openHours = formatOpenHoursRange(openTime, closeTime);
    const sysSettings = await getSystemSettings();
    const defaultGst =
      body?.gstPercent !== undefined && Number.isFinite(Number(body.gstPercent))
        ? Math.min(28, Math.max(0, Number(body.gstPercent)))
        : sysSettings.defaultGstPercent ?? 5;

    const branch = await prisma.$transaction(async (tx) => {
      const createdBranch = await tx.branch.create({
        data: {
          name,
          slug,
          location,
          description: body?.description ? String(body.description).trim() : null,
          image: body?.image
            ? String(body.image).trim()
            : "/images/canteens/main-cafeteria.jpg",
          contactPhone: body?.contactPhone
            ? String(body.contactPhone).trim()
            : null,
          prepTimeLabel:
            typeof body?.prepTimeLabel === "string" && body.prepTimeLabel.trim()
              ? body.prepTimeLabel.trim()
              : "10-15 mins",
          openTime,
          closeTime,
          openHours,
          gstPercent: defaultGst,
          packagingCharge:
            body?.packagingCharge !== undefined &&
            Number.isFinite(Number(body.packagingCharge))
              ? Math.min(500, Math.max(0, Number(body.packagingCharge)))
              : 0,
          themeColor: String(body?.themeColor || "peach"),
          iconKey: String(body?.iconKey || "school"),
          isOpen: body?.isOpen ?? true,
          rating: 0,
        },
      });

      await tx.customer.create({
        data: {
          name: managerName,
          accountType: "CANTEEN_MANAGER",
          email: emailCheck.normalized,
          phone: normalizedPhone,
          passwordHash: hashPassword(managerPassword),
          studentOrStaffId: managerCode,
          department: createdBranch.name,
          branchId: createdBranch.id,
          walletBalance: 0,
          loyaltyPoints: 0,
        },
      });

      return tx.branch.findUnique({
        where: { id: createdBranch.id },
        include: {
          _count: {
            select: {
              menuItems: { where: { isArchived: false } },
              orders: true,
              tables: true,
              reviews: { where: { targetType: "BRANCH" } },
            },
          },
          managers: {
            where: { accountType: "CANTEEN_MANAGER" },
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              studentOrStaffId: true,
            },
          },
        },
      });
    });

    if (branch) {
      await notifyRoles({
        accountTypes: ["UNIVERSITY", "ADMIN"],
        excludeRecipientId: session.customerId,
        title: `New Campus Canteen: ${branch.name}`,
        message: `${branch.location} (${branch.openHours} IST) added by ${session.name}.`,
        category: "CANTEEN",
        link: "/university",
      });
    }

    return NextResponse.json(
      { branch: branch ? enrichBranch(branch) : null },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/branches error:", error);
    return NextResponse.json({ error: "Failed to create canteen branch." }, { status: 500 });
  }
}

type ExistingBranchFields = {
  id: string;
  name: string;
  location: string;
  openTime: string;
  closeTime: string;
  openHours: string;
  acceptDineIn: boolean;
  acceptTakeaway: boolean;
  allowUpiPayment: boolean;
  allowCashPayment: boolean;
  merchantUpiId: string | null;
  merchantPayeeName: string | null;
  gstPercent: number;
  packagingCharge: number;
};

function buildValidatedBranchUpdate(
  body: Record<string, unknown>,
  existing: ExistingBranchFields
): { error?: string; data?: Record<string, unknown>; nextName: string } {
  const nextOpenTime =
    typeof body.openTime === "string" && body.openTime.trim()
      ? body.openTime.trim()
      : existing.openTime;
  const nextCloseTime =
    typeof body.closeTime === "string" && body.closeTime.trim()
      ? body.closeTime.trim()
      : existing.closeTime;

  if (!isValidHHmm(nextOpenTime) || !isValidHHmm(nextCloseTime)) {
    return {
      error: "Opening and closing times must be in HH:mm format (IST).",
      nextName: existing.name,
    };
  }
  if (nextOpenTime === nextCloseTime) {
    return {
      error: "Opening time and closing time cannot be the same.",
      nextName: existing.name,
    };
  }

  const nextName =
    typeof body.name === "string" ? body.name.trim() : existing.name;
  const nextLocation =
    typeof body.location === "string" ? body.location.trim() : existing.location;

  if (!nextName || !nextLocation) {
    return {
      error: "Canteen name and campus location cannot be empty.",
      nextName: existing.name,
    };
  }

  const nextAcceptDineIn =
    typeof body.acceptDineIn === "boolean"
      ? body.acceptDineIn
      : existing.acceptDineIn;
  const nextAcceptTakeaway =
    typeof body.acceptTakeaway === "boolean"
      ? body.acceptTakeaway
      : existing.acceptTakeaway;

  if (!nextAcceptDineIn && !nextAcceptTakeaway) {
    return {
      error:
        "At least one ordering option (Dine-In or Counter Pickup) must be enabled.",
      nextName: existing.name,
    };
  }

  const nextGstPercent =
    body.gstPercent !== undefined ? Number(body.gstPercent) : existing.gstPercent;
  if (!Number.isFinite(nextGstPercent) || nextGstPercent < 0 || nextGstPercent > 28) {
    return {
      error: "GST percentage must be between 0% and 28%.",
      nextName: existing.name,
    };
  }

  const nextPackagingCharge =
    body.packagingCharge !== undefined
      ? Number(body.packagingCharge)
      : existing.packagingCharge;
  if (
    !Number.isFinite(nextPackagingCharge) ||
    nextPackagingCharge < 0 ||
    nextPackagingCharge > 500
  ) {
    return {
      error: "Packaging charge must be between ₹0 and ₹500.",
      nextName: existing.name,
    };
  }

  const nextAllowUpiPayment =
    typeof body.allowUpiPayment === "boolean"
      ? body.allowUpiPayment
      : existing.allowUpiPayment;
  const nextAllowCashPayment =
    typeof body.allowCashPayment === "boolean"
      ? body.allowCashPayment
      : existing.allowCashPayment;
  if (!nextAllowUpiPayment && !nextAllowCashPayment) {
    return {
      error:
        "At least one payment mode (UPI or Cash on Counter) must stay enabled.",
      nextName: existing.name,
    };
  }

  const rawMerchantUpiId =
    body.merchantUpiId !== undefined
      ? String(body.merchantUpiId || "").trim()
      : existing.merchantUpiId || "";
  if (rawMerchantUpiId && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(rawMerchantUpiId)) {
    return {
      error:
        "Canteen UPI ID must follow the format name@bank (e.g. boyshostel@okicici).",
      nextName: existing.name,
    };
  }

  const nextMerchantPayeeName =
    body.merchantPayeeName !== undefined
      ? String(body.merchantPayeeName || "").trim()
      : existing.merchantPayeeName || "";
  if (nextMerchantPayeeName.length > 40) {
    return {
      error: "Merchant Payee Name must be 40 characters or fewer.",
      nextName: existing.name,
    };
  }

  const rawContactPhone =
    body.contactPhone !== undefined
      ? String(body.contactPhone || "").trim()
      : undefined;
  if (rawContactPhone) {
    const phoneCheck = normalizeIdentifier(rawContactPhone, "phone");
    if (!phoneCheck.valid) {
      return {
        error: `Counter Contact Phone: ${phoneCheck.error}`,
        nextName: existing.name,
      };
    }
  }

  const shouldUpdateHours =
    typeof body.openTime === "string" || typeof body.closeTime === "string";

  const data: Record<string, unknown> = {
    name: nextName,
    location: nextLocation,
    ...(body.description !== undefined
      ? {
          description: body.description ? String(body.description).trim() : null,
        }
      : {}),
    ...(body.image !== undefined
      ? {
          image:
            typeof body.image === "string" && body.image.trim()
              ? body.image.trim()
              : null,
        }
      : {}),
    ...(rawContactPhone !== undefined
      ? { contactPhone: rawContactPhone || null }
      : {}),
    ...(typeof body.prepTimeLabel === "string" && body.prepTimeLabel.trim()
      ? { prepTimeLabel: body.prepTimeLabel.trim() }
      : {}),
    ...(typeof body.themeColor === "string" && body.themeColor.trim()
      ? { themeColor: body.themeColor.trim() }
      : {}),
    ...(typeof body.iconKey === "string" && body.iconKey.trim()
      ? { iconKey: body.iconKey.trim() }
      : {}),
    acceptDineIn: nextAcceptDineIn,
    acceptTakeaway: nextAcceptTakeaway,
    allowUpiPayment: nextAllowUpiPayment,
    allowCashPayment: nextAllowCashPayment,
    merchantUpiId: rawMerchantUpiId || null,
    merchantPayeeName: nextMerchantPayeeName || null,
    gstPercent: nextGstPercent,
    packagingCharge: nextPackagingCharge,
    ...(shouldUpdateHours
      ? {
          openTime: nextOpenTime,
          closeTime: nextCloseTime,
          openHours: formatOpenHoursRange(nextOpenTime, nextCloseTime),
        }
      : typeof body.openHours === "string" && body.openHours.trim()
      ? { openHours: body.openHours.trim() }
      : {}),
    ...(typeof body.isOpen === "boolean" ? { isOpen: body.isOpen } : {}),
  };

  return { data, nextName };
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || (session.role !== "ADMIN" && session.role !== "CANTEEN_MANAGER")) {
      return NextResponse.json(
        { error: "Unauthorized to update canteen settings." },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;

    if (session.role === "CANTEEN_MANAGER") {
      if (!session.branchId) {
        return NextResponse.json(
          { error: "Manager is not assigned to any canteen." },
          { status: 403 }
        );
      }
      if (body?.id && String(body.id) !== session.branchId) {
        return NextResponse.json(
          { error: "You can only change settings for your own canteen." },
          { status: 403 }
        );
      }
      if (
        body?.managerEmail !== undefined ||
        body?.managerPassword !== undefined ||
        body?.managerName !== undefined
      ) {
        return NextResponse.json(
          { error: "Only Admins can update manager login credentials." },
          { status: 403 }
        );
      }

      const existing = await prisma.branch.findUnique({
        where: { id: session.branchId },
      });
      if (!existing) {
        return NextResponse.json({ error: "Canteen branch not found." }, { status: 404 });
      }

      const validated = buildValidatedBranchUpdate(body, existing);
      if (validated.error || !validated.data) {
        return NextResponse.json(
          { error: validated.error || "Invalid canteen update payload." },
          { status: 400 }
        );
      }

      const cafeteriaEmailRaw =
        typeof body.cafeteriaEmail === "string" ? body.cafeteriaEmail.trim() : "";
      const cafeteriaPassword =
        typeof body.cafeteriaPassword === "string" ? body.cafeteriaPassword : "";
      const cafeteriaNameRaw =
        typeof body.cafeteriaName === "string" ? body.cafeteriaName.trim() : "";

      let normalizedCafeteriaEmail: string | undefined;
      if (cafeteriaEmailRaw) {
        const emailCheck = normalizeIdentifier(cafeteriaEmailRaw, "email");
        if (!emailCheck.valid) {
          return NextResponse.json({ error: emailCheck.error }, { status: 400 });
        }
        normalizedCafeteriaEmail = emailCheck.normalized;
      }

      if (cafeteriaPassword && cafeteriaPassword.length < 6) {
        return NextResponse.json(
          { error: "Cafeteria staff password must be at least 6 characters long." },
          { status: 400 }
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const updatedBranch = await tx.branch.update({
          where: { id: session.branchId! },
          data: validated.data!,
          include: {
            _count: {
              select: {
                menuItems: { where: { isArchived: false } },
                orders: true,
                tables: true,
                reviews: { where: { targetType: "BRANCH" } },
              },
            },
          },
        });

        if (normalizedCafeteriaEmail || cafeteriaPassword || cafeteriaNameRaw) {
          const existingStaff = await tx.customer.findFirst({
            where: { branchId: session.branchId!, accountType: "CAFETERIA_STAFF" },
          });
          if (normalizedCafeteriaEmail) {
            const owner = await tx.customer.findUnique({
              where: { email: normalizedCafeteriaEmail },
            });
            if (owner && owner.id !== existingStaff?.id) {
              throw new Error(
                "This Cafeteria email ID is already registered to another account."
              );
            }
          }
          if (existingStaff) {
            await tx.customer.update({
              where: { id: existingStaff.id },
              data: {
                ...(normalizedCafeteriaEmail ? { email: normalizedCafeteriaEmail } : {}),
                ...(cafeteriaPassword
                  ? { passwordHash: hashPassword(cafeteriaPassword) }
                  : {}),
                ...(cafeteriaNameRaw ? { name: cafeteriaNameRaw } : {}),
                department: updatedBranch.name,
              },
            });
          } else {
            if (!normalizedCafeteriaEmail || !cafeteriaPassword) {
              throw new Error(
                "Both Cafeteria email ID and password are required to create a Cafeteria Management login."
              );
            }
            await tx.customer.create({
              data: {
                name: cafeteriaNameRaw || `${updatedBranch.name} Kitchen`,
                accountType: "CAFETERIA_STAFF",
                email: normalizedCafeteriaEmail,
                passwordHash: hashPassword(cafeteriaPassword),
                studentOrStaffId: `CAF-${crypto.randomInt(100000, 999999)}`,
                department: updatedBranch.name,
                branchId: updatedBranch.id,
                walletBalance: 0,
                loyaltyPoints: 0,
              },
            });
          }
        }

        if (validated.nextName !== existing.name) {
          await tx.customer.updateMany({
            where: {
              branchId: session.branchId!,
              accountType: { in: ["CANTEEN_MANAGER", "CAFETERIA_STAFF"] },
            },
            data: { department: validated.nextName },
          });
        }

        return tx.branch.findUniqueOrThrow({
          where: { id: updatedBranch.id },
          include: {
            _count: {
              select: {
                menuItems: { where: { isArchived: false } },
                orders: true,
                tables: true,
                reviews: { where: { targetType: "BRANCH" } },
              },
            },
            managers: {
              where: { accountType: "CAFETERIA_STAFF" },
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                studentOrStaffId: true,
              },
            },
          },
        });
      });

      const enriched = enrichBranch(updated);
      await notifyRoles({
        accountTypes: ["CAFETERIA_STAFF"],
        branchId: session.branchId,
        scopeBranchId: session.branchId,
        excludeRecipientId: session.customerId,
        title: `Canteen Settings Updated • ${updated.name}`,
        message: `Status: ${enriched.isOpen ? "Open" : "Closed"} (${enriched.openHours} IST). Counter details synced.`,
        category: "CANTEEN",
        link: "/kitchen",
      });

      return NextResponse.json({ branch: enriched });
    }

    // ADMIN branch update
    if (!body?.id) {
      return NextResponse.json({ error: "Branch id is required." }, { status: 400 });
    }

    const branchId = String(body.id);
    const existingBranch = await prisma.branch.findUnique({
      where: { id: branchId },
      include: {
        managers: {
          where: { accountType: "CANTEEN_MANAGER" },
          take: 1,
        },
      },
    });

    if (!existingBranch) {
      return NextResponse.json({ error: "Canteen branch not found." }, { status: 404 });
    }

    const validated = buildValidatedBranchUpdate(body, existingBranch);
    if (validated.error || !validated.data) {
      return NextResponse.json(
        { error: validated.error || "Invalid canteen update payload." },
        { status: 400 }
      );
    }

    const managerEmailRaw =
      typeof body.managerEmail === "string" ? body.managerEmail.trim() : "";
    const managerPassword =
      typeof body.managerPassword === "string" ? body.managerPassword : "";
    const managerNameRaw =
      typeof body.managerName === "string" ? body.managerName.trim() : "";

    let normalizedEmail: string | undefined;
    if (managerEmailRaw) {
      const emailCheck = normalizeIdentifier(managerEmailRaw, "email");
      if (!emailCheck.valid) {
        return NextResponse.json({ error: emailCheck.error }, { status: 400 });
      }
      normalizedEmail = emailCheck.normalized;

      const emailOwner = await prisma.customer.findUnique({
        where: { email: normalizedEmail },
      });
      const currentManager = existingBranch.managers[0];
      if (emailOwner && emailOwner.id !== currentManager?.id) {
        return NextResponse.json(
          { error: "This email ID is already in use by another account." },
          { status: 400 }
        );
      }
    }

    if (managerPassword && managerPassword.length < 6) {
      return NextResponse.json(
        { error: "Canteen password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const branch = await prisma.$transaction(async (tx) => {
      const updatedBranch = await tx.branch.update({
        where: { id: branchId },
        data: validated.data!,
      });

      const currentManager = existingBranch.managers[0];
      if (currentManager) {
        if (normalizedEmail || managerPassword || managerNameRaw || body.name) {
          await tx.customer.update({
            where: { id: currentManager.id },
            data: {
              ...(normalizedEmail ? { email: normalizedEmail } : {}),
              ...(managerPassword
                ? { passwordHash: hashPassword(managerPassword) }
                : {}),
              ...(managerNameRaw ? { name: managerNameRaw } : {}),
              department: updatedBranch.name,
              branchId: updatedBranch.id,
            },
          });
        }
      } else if (normalizedEmail || managerPassword) {
        if (!normalizedEmail || !managerPassword) {
          throw new Error(
            "Both canteen email ID and password are required to set a manager login."
          );
        }
        await tx.customer.create({
          data: {
            name: managerNameRaw || `${updatedBranch.name} Manager`,
            accountType: "CANTEEN_MANAGER",
            email: normalizedEmail,
            passwordHash: hashPassword(managerPassword),
            studentOrStaffId: `MGR-${crypto.randomInt(100000, 999999)}`,
            department: updatedBranch.name,
            branchId: updatedBranch.id,
            walletBalance: 0,
            loyaltyPoints: 0,
          },
        });
      }

      if (validated.nextName !== existingBranch.name) {
        await tx.customer.updateMany({
          where: {
            branchId: updatedBranch.id,
            accountType: { in: ["CANTEEN_MANAGER", "CAFETERIA_STAFF"] },
          },
          data: { department: updatedBranch.name },
        });
      }

      return tx.branch.findUnique({
        where: { id: updatedBranch.id },
        include: {
          _count: {
            select: {
              menuItems: { where: { isArchived: false } },
              orders: true,
              tables: true,
              reviews: { where: { targetType: "BRANCH" } },
            },
          },
          managers: {
            where: { accountType: "CANTEEN_MANAGER" },
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              studentOrStaffId: true,
            },
          },
        },
      });
    });

    if (branch) {
      await notifyRoles({
        accountTypes: ["CANTEEN_MANAGER"],
        branchId: branch.id,
        scopeBranchId: branch.id,
        excludeRecipientId: session.customerId,
        title: `Canteen Config Updated • ${branch.name}`,
        message: `Admin updated settings/credentials (${branch.openHours} IST).`,
        category: "CANTEEN",
        link: "/settings",
      });
    }

    return NextResponse.json({ branch: branch ? enrichBranch(branch) : null });
  } catch (error) {
    console.error("PATCH /api/branches error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to update canteen branch.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admins can remove canteen branches." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Branch id is required." }, { status: 400 });
    }

    await prisma.$transaction([
      prisma.menuItem.deleteMany({
        where: { branchId: id, orderItems: { none: {} } },
      }),
      prisma.menuItem.updateMany({
        where: { branchId: id },
        data: { isArchived: true, isAvailable: false },
      }),
      prisma.customer.deleteMany({
        where: {
          branchId: id,
          accountType: { in: ["CANTEEN_MANAGER", "CAFETERIA_STAFF"] },
        },
      }),
      prisma.branch.delete({ where: { id } }),
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/branches error:", error);
    return NextResponse.json({ error: "Failed to delete canteen branch." }, { status: 500 });
  }
}
