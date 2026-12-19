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
    const orderBranchFilter = scopedBranchId ? { branchId: scopedBranchId } : {};

    const [
      paidAggregate,
      totalOrders,
      activeOrders,
      recentOrders,
      groupedPopular,
      availableMenuCount,
      totalTables,
      occupiedTables,
      branches,
      totalCustomerCount,
      scopedCustomers,
      lowStockCount,
    ] = await Promise.all([
      prisma.order.aggregate({
        where: { ...orderBranchFilter, paymentStatus: "PAID" },
        _sum: { totalAmount: true },
      }),
      prisma.order.count({ where: orderBranchFilter }),
      prisma.order.count({
        where: {
          ...orderBranchFilter,
          status: { notIn: ["COMPLETED", "CANCELLED"] },
        },
      }),
      prisma.order.findMany({
        where: orderBranchFilter,
        orderBy: { createdAt: "desc" },
        take: 8,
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
      prisma.orderItem.groupBy({
        by: ["menuItemId"],
        where: scopedBranchId ? { order: { branchId: scopedBranchId } } : undefined,
        _sum: { quantity: true, totalPrice: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: 5,
      }),
      prisma.menuItem.count({
        where: {
          isArchived: false,
          isAvailable: true,
          ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
        },
      }),
      prisma.table.count({
        where: scopedBranchId ? { branchId: scopedBranchId } : undefined,
      }),
      prisma.table.count({
        where: {
          status: "OCCUPIED",
          ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
        },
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
      scopedBranchId ? Promise.resolve(0) : prisma.customer.count(),
      scopedBranchId
        ? prisma.order.groupBy({
            by: ["customerId"],
            where: { branchId: scopedBranchId, customerId: { not: null } },
          })
        : Promise.resolve([]),
      prisma.inventory.count({
        where: {
          status: { not: "IN_STOCK" },
          ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
        },
      }),
    ]);

    const popularIds = groupedPopular.map((g) => g.menuItemId);
    const popularMetaRows =
      popularIds.length > 0
        ? await prisma.menuItem.findMany({
            where: { id: { in: popularIds } },
            select: { id: true, name: true, category: true },
          })
        : [];
    const popularMetaMap = new Map(popularMetaRows.map((m) => [m.id, m]));

    const popularItems = groupedPopular.map((g) => {
      const meta = popularMetaMap.get(g.menuItemId);
      return {
        id: g.menuItemId,
        name: meta?.name ?? "Dish",
        category: meta?.category ?? "Menu",
        ordersCount: g._sum.quantity ?? 0,
        revenue: g._sum.totalPrice ?? 0,
      };
    });

    return NextResponse.json({
      stats: {
        totalRevenue: paidAggregate._sum.totalAmount ?? 0,
        totalOrders,
        activeOrders,
        totalCustomers: scopedBranchId ? scopedCustomers.length : totalCustomerCount,
        availableMenuCount,
        occupiedTables,
        totalTables,
        lowStockCount,
      },
      recentOrders,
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
