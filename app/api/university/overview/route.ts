import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computeBranchStatus } from "@/lib/istTime";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "UNIVERSITY") {
      return NextResponse.json(
        { error: "Only University authority accounts can access the University Portal." },
        { status: 403 }
      );
    }

    const [
      branches,
      departments,
      customers,
      totalOrders,
      activeOrders,
      paidAgg,
      itemGroups,
    ] = await Promise.all([
      prisma.branch.findMany({
        orderBy: { name: "asc" },
        include: {
          _count: {
            select: {
              menuItems: { where: { isArchived: false } },
              orders: true,
              tables: true,
            },
          },
        },
      }),
      prisma.department.findMany({ orderBy: { name: "asc" } }),
      prisma.customer.findMany({
        select: { id: true, accountType: true, department: true },
      }),
      prisma.order.count(),
      prisma.order.count({
        where: { status: { notIn: ["COMPLETED", "CANCELLED"] } },
      }),
      prisma.order.aggregate({
        where: { paymentStatus: "PAID" },
        _sum: { totalAmount: true },
      }),
      prisma.orderItem.groupBy({
        by: ["menuItemId"],
        where: { order: { status: { not: "CANCELLED" } } },
        _sum: { quantity: true, totalPrice: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: 6,
      }),
    ]);

    const topIds = itemGroups.map((g) => g.menuItemId);
    const topMenus =
      topIds.length > 0
        ? await prisma.menuItem.findMany({
            where: { id: { in: topIds } },
            select: { id: true, name: true, category: true },
          })
        : [];
    const menuMetaMap = new Map(topMenus.map((m) => [m.id, m]));

    const enrichedBranches = branches.map((b) => ({
      ...b,
      ...computeBranchStatus(b),
    }));

    const totalRevenue = paidAgg._sum.totalAmount ?? 0;

    const roleCounts: Record<string, number> = {};
    const deptCounts = new Map<string, { students: number; faculty: number }>();

    for (const c of customers) {
      roleCounts[c.accountType] = (roleCounts[c.accountType] || 0) + 1;
      if (c.department && (c.accountType === "STUDENT" || c.accountType === "FACULTY")) {
        const cur = deptCounts.get(c.department) ?? { students: 0, faculty: 0 };
        if (c.accountType === "STUDENT") cur.students += 1;
        else cur.faculty += 1;
        deptCounts.set(c.department, cur);
      }
    }

    const departmentSummary = departments.map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
      students: deptCounts.get(d.name)?.students ?? 0,
      faculty: deptCounts.get(d.name)?.faculty ?? 0,
    }));

    const popularItems = itemGroups.map((g) => {
      const meta = menuMetaMap.get(g.menuItemId);
      return {
        id: g.menuItemId,
        name: meta?.name || "Menu Item",
        category: meta?.category || "General",
        ordersCount: g._sum.quantity ?? 0,
        revenue: g._sum.totalPrice ?? 0,
      };
    });

    return NextResponse.json({
      stats: {
        totalBranches: enrichedBranches.length,
        openBranches: enrichedBranches.filter((b) => b.isOpen).length,
        totalDepartments: departments.length,
        totalUsers: customers.length,
        studentCount: roleCounts.STUDENT ?? 0,
        facultyCount: roleCounts.FACULTY ?? 0,
        managerCount: roleCounts.CANTEEN_MANAGER ?? 0,
        totalOrders,
        activeOrders,
        totalRevenue,
      },
      branches: enrichedBranches,
      departments: departmentSummary,
      popularItems,
    });
  } catch (error) {
    console.error("GET /api/university/overview error:", error);
    return NextResponse.json(
      { error: "Failed to load university overview." },
      { status: 500 }
    );
  }
}
