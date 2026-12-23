import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ACCOUNTS") {
      return NextResponse.json(
        { error: "Only Accounts Portal officers can access financial ledgers." },
        { status: 403 }
      );
    }

    const [orders, branches] = await Promise.all([
      prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          branch: { select: { id: true, name: true } },
          customer: {
            select: {
              id: true,
              name: true,
              accountType: true,
              studentOrStaffId: true,
              department: true,
            },
          },
          items: {
            include: {
              menuItem: { select: { name: true } },
            },
          },
        },
      }),
      prisma.branch.findMany({
        select: { id: true, name: true, location: true },
        orderBy: { name: "asc" },
      }),
    ]);

    const paidOrders = orders.filter(
      (o) => o.paymentStatus === "PAID" && o.status !== "CANCELLED"
    );
    const unpaidOrders = orders.filter(
      (o) => o.paymentStatus === "UNPAID" && o.status !== "CANCELLED"
    );

    const paidRevenue = paidOrders.reduce((s, o) => s + o.totalAmount, 0);
    const pendingAmount = unpaidOrders.reduce((s, o) => s + o.totalAmount, 0);
    const totalGstCollected = paidOrders.reduce((s, o) => s + o.tax, 0);

    const methodMap = new Map<string, { method: string; count: number; amount: number }>();
    for (const o of paidOrders) {
      const key = o.paymentMethod || "UPI";
      const cur = methodMap.get(key) ?? { method: key, count: 0, amount: 0 };
      cur.count += 1;
      cur.amount += o.totalAmount;
      methodMap.set(key, cur);
    }

    const branchMap = new Map<
      string,
      { branchId: string; branchName: string; paidAmount: number; unpaidAmount: number; orderCount: number }
    >();
    for (const b of branches) {
      branchMap.set(b.id, {
        branchId: b.id,
        branchName: b.name,
        paidAmount: 0,
        unpaidAmount: 0,
        orderCount: 0,
      });
    }
    for (const o of orders) {
      const bId = o.branch?.id || "unassigned";
      const cur = branchMap.get(bId) ?? {
        branchId: bId,
        branchName: o.branch?.name || "Main Canteen",
        paidAmount: 0,
        unpaidAmount: 0,
        orderCount: 0,
      };
      cur.orderCount += 1;
      if (o.paymentStatus === "PAID") cur.paidAmount += o.totalAmount;
      if (o.paymentStatus === "UNPAID") cur.unpaidAmount += o.totalAmount;
      branchMap.set(bId, cur);
    }

    return NextResponse.json({
      summary: {
        paidRevenue,
        pendingAmount,
        totalGstCollected,
        paidCount: paidOrders.length,
        unpaidCount: unpaidOrders.length,
      },
      paymentMethods: Array.from(methodMap.values()),
      branchLedger: Array.from(branchMap.values()),
      orders,
    });
  } catch (error) {
    console.error("GET /api/accounts error:", error);
    return NextResponse.json(
      { error: "Failed to load accounts portal data." },
      { status: 500 }
    );
  }
}
