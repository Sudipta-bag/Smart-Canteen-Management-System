import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "DEPARTMENT") {
      return NextResponse.json(
        { error: "Only Departmental coordinators can access the Departmental Portal." },
        { status: 403 }
      );
    }

    const me = await prisma.customer.findUnique({
      where: { id: session.customerId },
      select: { department: true, name: true, studentOrStaffId: true },
    });

    const deptName = me?.department || session.department || "";
    if (!deptName) {
      return NextResponse.json(
        { error: "No department is assigned to this account." },
        { status: 400 }
      );
    }

    const members = await prisma.customer.findMany({
      where: {
        department: deptName,
        accountType: { in: ["STUDENT", "FACULTY"] },
      },
      orderBy: [{ accountType: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        accountType: true,
        email: true,
        phone: true,
        studentOrStaffId: true,
        rollNumber: true,
        semester: true,
        walletBalance: true,
        loyaltyPoints: true,
        _count: { select: { orders: true } },
      },
    });

    const memberIds = members.map((m) => m.id);
    const deptOrders = await prisma.order.findMany({
      where: {
        customerId: { in: [...memberIds, session.customerId] },
      },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        branch: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true, accountType: true, rollNumber: true } },
        items: {
          include: {
            menuItem: { select: { id: true, name: true, category: true } },
          },
        },
      },
    });

    const studentCount = members.filter((m) => m.accountType === "STUDENT").length;
    const facultyCount = members.filter((m) => m.accountType === "FACULTY").length;
    const totalSpent = deptOrders
      .filter((o) => o.paymentStatus === "PAID")
      .reduce((sum, o) => sum + o.totalAmount, 0);

    return NextResponse.json({
      department: deptName,
      coordinator: {
        name: me?.name || session.name,
        staffId: me?.studentOrStaffId,
      },
      stats: {
        totalMembers: members.length,
        studentCount,
        facultyCount,
        totalOrders: deptOrders.length,
        totalSpent,
      },
      members,
      recentOrders: deptOrders,
    });
  } catch (error) {
    console.error("GET /api/department/overview error:", error);
    return NextResponse.json(
      { error: "Failed to load departmental overview." },
      { status: 500 }
    );
  }
}
