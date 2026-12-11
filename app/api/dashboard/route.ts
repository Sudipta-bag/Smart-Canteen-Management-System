import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computeBranchStatus } from "@/lib/istTime";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session || (session.role !== "ADMIN" && session.role !== "CANTEEN_MANAGER")) {
      return NextResponse.json(
        { error: "Unauthorized to view dashboard metrics." },
        { status: 403 }
      );
    }

    const scopedBranchId =
      session.role === "CANTEEN_MANAGER" ? session.branchId || "__none__" : undefined;

    const [orders, menuItems, tables, branches, totalCustomerCount, lowStockCount] =
      await Promise.all([
        prisma.order.findMany({
          where: scopedBranchId ? { branchId: scopedBranchId } : undefined,
          orderBy: { createdAt: "desc" },
          include: {
            branch: { select: { name: true } },
            customer: { select: { name: true } },
            items: {
              include: {
                menuItem: { select: { id: true, name: true, category: true } },
              },
            },
          },
        }),
        prisma.menuItem.findMany({
          where: {
            isArchived: false,
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
          },
        }),
        prisma.table.findMany({
          where: scopedBranchId ? { branchId: scopedBranchId } : undefined,
        }),
        prisma.branch.findMany({
          where: scopedBranchId ? { id: scopedBranchId } : undefined,
          include: {
            _count: {
              select: {
                orders: true,
                menuItems: { where: { isArchived: false } },
              },
            },
          },
        }),
        scopedBranchId
          ? Promise.resolve(0)
          : prisma.customer.count(),
        prisma.inventory.count({
          where: {
            status: { not: "IN_STOCK" },
            ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
          },
        }),
      ]);

    const totalRevenue = orders
      .filter((o) => o.paymentStatus === "PAID")
      .reduce((sum, o) => sum + o.totalAmount, 0);

    const activeOrders = orders.filter(
      (o) => !["COMPLETED", "CANCELLED"].includes(o.status)
    ).length;

    const itemTotals = new Map<
      string,
      { id: string; name: string; category: string; ordersCount: number; revenue: number }
    >();

    for (const order of orders) {
      for (const line of order.items) {
        const key = line.menuItemId;
        const current = itemTotals.get(key) ?? {
          id: key,
          name: line.menuItem.name,
          category: line.menuItem.category,
          ordersCount: 0,
          revenue: 0,
        };
        current.ordersCount += line.quantity;
        current.revenue += line.totalPrice;
        itemTotals.set(key, current);
      }
    }

    const popularItems = Array.from(itemTotals.values())
      .sort((a, b) => b.ordersCount - a.ordersCount)
      .slice(0, 5);

    const occupiedTables = tables.filter((t) => t.status === "OCCUPIED").length;

    const scopedCustomerCount = scopedBranchId
      ? new Set(orders.map((o) => o.customerId).filter(Boolean)).size
      : totalCustomerCount;

    return NextResponse.json({
      stats: {
        totalRevenue,
        totalOrders: orders.length,
        activeOrders,
        totalCustomers: scopedCustomerCount,
        availableMenuCount: menuItems.filter((m) => m.isAvailable).length,
        occupiedTables,
        totalTables: tables.length,
        lowStockCount,
      },
      recentOrders: orders.slice(0, 8),
      popularItems,
      branches: branches.map((b) => ({ ...b, ...computeBranchStatus(b) })),
    });
  } catch (error) {
    console.error("GET /api/dashboard error:", error);
    return NextResponse.json(
      { error: "Failed to load dashboard metrics." },
      { status: 500 }
    );
  }
}
