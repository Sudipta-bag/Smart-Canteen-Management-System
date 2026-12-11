import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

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
    const customer = await prisma.customer.create({
      data: {
        name: String(body.name),
        email: body.email ? String(body.email) : null,
        phone: body.phone ? String(body.phone) : null,
        studentOrStaffId: body.studentOrStaffId ? String(body.studentOrStaffId) : null,
        walletBalance: Number(body.walletBalance ?? 500),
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
