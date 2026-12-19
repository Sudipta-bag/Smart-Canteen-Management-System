import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizeIdentifier } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admins can view campus users and roles." },
        { status: 403 }
      );
    }

    const customers = await prisma.customer.findMany({
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        accountType: true,
        email: true,
        phone: true,
        studentOrStaffId: true,
        rollNumber: true,
        department: true,
        semester: true,
        branchId: true,
        branch: { select: { id: true, name: true } },
        loyaltyPoints: true,
        walletBalance: true,
        _count: { select: { orders: true } },
      },
    });
    return NextResponse.json({ customers });
  } catch (error) {
    console.error("GET /api/customers error:", error);
    return NextResponse.json({ error: "Failed to fetch customers." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admins can create customer records." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const name = String(body?.name ?? "").trim();
    if (!name) {
      return NextResponse.json(
        { error: "Customer name is required." },
        { status: 400 }
      );
    }

    let normalizedEmail: string | null = null;
    if (body?.email && String(body.email).trim()) {
      const check = normalizeIdentifier(String(body.email), "email");
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      normalizedEmail = check.normalized;
    }

    let normalizedPhone: string | null = null;
    if (body?.phone && String(body.phone).trim()) {
      const check = normalizeIdentifier(String(body.phone), "phone");
      if (!check.valid) {
        return NextResponse.json({ error: check.error }, { status: 400 });
      }
      normalizedPhone = check.normalized;
    }

    const studentOrStaffId = body?.studentOrStaffId
      ? String(body.studentOrStaffId).trim()
      : null;

    const walletBalance =
      body?.walletBalance !== undefined ? Number(body.walletBalance) : 500;
    if (!Number.isFinite(walletBalance) || walletBalance < 0 || walletBalance > 100000) {
      return NextResponse.json(
        { error: "Wallet balance must be between ₹0 and ₹1,00,000." },
        { status: 400 }
      );
    }

    const existing = await prisma.customer.findFirst({
      where: {
        OR: [
          ...(normalizedEmail ? [{ email: normalizedEmail }] : []),
          ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
          ...(studentOrStaffId ? [{ studentOrStaffId }] : []),
        ],
      },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email, phone, or ID already exists." },
        { status: 400 }
      );
    }

    const customer = await prisma.customer.create({
      data: {
        name,
        email: normalizedEmail,
        phone: normalizedPhone,
        studentOrStaffId,
        walletBalance: Math.round(walletBalance * 100) / 100,
      },
      select: {
        id: true,
        name: true,
        accountType: true,
        email: true,
        phone: true,
        studentOrStaffId: true,
        walletBalance: true,
      },
    });
    return NextResponse.json({ customer }, { status: 201 });
  } catch (error) {
    console.error("POST /api/customers error:", error);
    return NextResponse.json({ error: "Failed to create customer." }, { status: 500 });
  }
}
