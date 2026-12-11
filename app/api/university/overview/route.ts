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

    const [branches, departments, customers, orders] = await Promise.all([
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
      prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          branch: { select: { id: true, name: true } },
          items: {
            include: {
              menuItem: { select: { id: true, name: true, category: true } },
            },
          },
        },
      }),
    ]);

    const enrichedBranches = branches.map((b) => ({
      ...b,
      ...computeBranchStatus(b),
    }));

    const totalRevenue = orders
      .filter((o) => o.paymentStatus === "PAID")
      .reduce((sum, o) => sum + o.totalAmount, 0);

    const activeOrders = orders.filter(
      (o) => !["COMPLETED", "CANCELLED"].includes(o.status)
    ).length;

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

    const itemTotals = new Map<
      string,
      { id: string; name: string; category: string; ordersCount: number; revenue: number }
    >();
    for (const order of orders) {
      for (const line of order.items) {
        const key = line.menuItemId;
        const cur = itemTotals.get(key) ?? {
          id: key,
          name: line.menuItem.name,
          category: line.menuItem.category,
          ordersCount: 0,
          revenue: 0,
        };
        cur.ordersCount += line.quantity;
        cur.revenue += line.totalPrice;
        itemTotals.set(key, cur);
      }
    }

    return NextResponse.json({
      stats: {
        totalBranches: enrichedBranches.length,
        openBranches: enrichedBranches.filter((b) => b.isOpen).length,
        totalDepartments: departments.length,
        totalUsers: customers.length,
        studentCount: roleCounts.STUDENT ?? 0,
        facultyCount: roleCounts.FACULTY ?? 0,
        managerCount: roleCounts.CANTEEN_MANAGER ?? 0,
        totalOrders: orders.length,
        activeOrders,
        totalRevenue,
      },
      branches: enrichedBranches,
      departments: departmentSummary,
      popularItems: Array.from(itemTotals.values())
        .sort((a, b) => b.ordersCount - a.ordersCount)
        .slice(0, 6),
    });
  } catch (error) {
    console.error("GET /api/university/overview error:", error);
    return NextResponse.json(
      { error: "Failed to load university overview." },
      { status: 500 }
    );
  }
}
