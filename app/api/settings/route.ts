import { NextRequest, NextResponse } from "next/server";
import {
  getServerSession,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizeIdentifier } from "@/lib/utils";
import {
  getSystemSettings,
  updateSystemSettings,
} from "@/services/settingsService";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [session, settings] = await Promise.all([
      getServerSession(),
      getSystemSettings(),
    ]);

    const publicSettings = {
      platformName: settings.platformName,
      universityName: settings.universityName,
      helpDeskEmail: settings.helpDeskEmail,
      helpDeskPhone: settings.helpDeskPhone,
      defaultGstPercent: settings.defaultGstPercent,
      allowUpiPayment: settings.allowUpiPayment,
      allowCashPayment: settings.allowCashPayment,
      allowSelfRegistration: settings.allowSelfRegistration,
      orderingEnabled: settings.orderingEnabled,
      maintenanceMessage: settings.maintenanceMessage,
      allowReviews: settings.allowReviews,
      updatedAt: settings.updatedAt,
    };

    if (session?.role !== "ADMIN") {
      return NextResponse.json({ settings: publicSettings });
    }

    const [
      adminAccount,
      branchesCount,
      customersCount,
      ordersCount,
      reviewsCount,
    ] = await Promise.all([
      prisma.customer.findUnique({
        where: { id: session.customerId },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          studentOrStaffId: true,
        },
      }),
      prisma.branch.count(),
      prisma.customer.count(),
      prisma.order.count(),
      prisma.review.count(),
    ]);

    return NextResponse.json({
      settings,
      adminProfile: adminAccount,
      metrics: {
        branchesCount,
        customersCount,
        ordersCount,
        reviewsCount,
      },
    });
  } catch (error) {
    console.error("GET /api/settings error:", error);
    return NextResponse.json(
      { error: "Failed to load system settings." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only System Administrators can update system settings." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const section = String(body?.section || "system");

    if (section === "profile") {
      const name = String(body?.name ?? "").trim();
      const emailRaw = String(body?.email ?? "").trim();
      const phoneRaw = String(body?.phone ?? "").trim();
      const currentPassword = String(body?.currentPassword ?? "");
      const newPassword = String(body?.newPassword ?? "");
      const confirmPassword = String(body?.confirmPassword ?? "");

      if (!name) {
        return NextResponse.json(
          { error: "Admin display name cannot be empty." },
          { status: 400 }
        );
      }

      const emailCheck = normalizeIdentifier(emailRaw, "email");
      if (!emailCheck.valid) {
        return NextResponse.json({ error: emailCheck.error }, { status: 400 });
      }

      let normalizedPhone: string | null = null;
      if (phoneRaw) {
        const phoneCheck = normalizeIdentifier(phoneRaw, "phone");
        if (!phoneCheck.valid) {
          return NextResponse.json(
            { error: phoneCheck.error },
            { status: 400 }
          );
        }
        normalizedPhone = phoneCheck.normalized;
      }

      const adminRecord = await prisma.customer.findUnique({
        where: { id: session.customerId },
      });
      if (!adminRecord) {
        return NextResponse.json(
          { error: "Admin account record not found." },
          { status: 404 }
        );
      }

      const duplicate = await prisma.customer.findFirst({
        where: {
          id: { not: adminRecord.id },
          OR: [
            { email: emailCheck.normalized },
            ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
          ],
        },
      });
      if (duplicate) {
        return NextResponse.json(
          {
            error:
              "Another account already uses that email address or mobile number.",
          },
          { status: 400 }
        );
      }

      let nextPasswordHash = adminRecord.passwordHash;
      if (newPassword || currentPassword || confirmPassword) {
        if (!currentPassword) {
          return NextResponse.json(
            { error: "Enter your current password to set a new password." },
            { status: 400 }
          );
        }
        if (
          !adminRecord.passwordHash ||
          !verifyPassword(currentPassword, adminRecord.passwordHash)
        ) {
          return NextResponse.json(
            { error: "Current password is incorrect." },
            { status: 400 }
          );
        }
        if (newPassword.length < 6) {
          return NextResponse.json(
            { error: "New password must be at least 6 characters long." },
            { status: 400 }
          );
        }
        if (newPassword !== confirmPassword) {
          return NextResponse.json(
            { error: "New password and confirm password do not match." },
            { status: 400 }
          );
        }
        nextPasswordHash = hashPassword(newPassword);
      }

      const updatedProfile = await prisma.customer.update({
        where: { id: adminRecord.id },
        data: {
          name,
          email: emailCheck.normalized,
          phone: normalizedPhone,
          passwordHash: nextPasswordHash,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          studentOrStaffId: true,
        },
      });

      return NextResponse.json({ ok: true, adminProfile: updatedProfile });
    }

    const updated = await updateSystemSettings({
      platformName:
        body?.platformName !== undefined ? String(body.platformName) : undefined,
      universityName:
        body?.universityName !== undefined
          ? String(body.universityName)
          : undefined,
      helpDeskEmail:
        body?.helpDeskEmail !== undefined
          ? String(body.helpDeskEmail)
          : undefined,
      helpDeskPhone:
        body?.helpDeskPhone !== undefined
          ? String(body.helpDeskPhone)
          : undefined,
      merchantUpiId:
        body?.merchantUpiId !== undefined
          ? String(body.merchantUpiId)
          : undefined,
      merchantPayeeName:
        body?.merchantPayeeName !== undefined
          ? String(body.merchantPayeeName)
          : undefined,
      defaultGstPercent:
        body?.defaultGstPercent !== undefined
          ? Number(body.defaultGstPercent)
          : undefined,
      allowUpiPayment:
        typeof body?.allowUpiPayment === "boolean"
          ? body.allowUpiPayment
          : undefined,
      allowCashPayment:
        typeof body?.allowCashPayment === "boolean"
          ? body.allowCashPayment
          : undefined,
      allowSelfRegistration:
        typeof body?.allowSelfRegistration === "boolean"
          ? body.allowSelfRegistration
          : undefined,
      orderingEnabled:
        typeof body?.orderingEnabled === "boolean"
          ? body.orderingEnabled
          : undefined,
      maintenanceMessage:
        body?.maintenanceMessage !== undefined
          ? String(body.maintenanceMessage)
          : undefined,
      allowReviews:
        typeof body?.allowReviews === "boolean" ? body.allowReviews : undefined,
    });

    return NextResponse.json({ ok: true, settings: updated });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save system settings.";
    console.error("PATCH /api/settings error:", error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
