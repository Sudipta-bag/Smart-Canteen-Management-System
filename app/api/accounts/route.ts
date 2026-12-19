import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyCustomer, notifyRoles } from "@/services/notificationService";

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

    const [orders, wallets, branches] = await Promise.all([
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
      prisma.customer.findMany({
        where: { accountType: { in: ["STUDENT", "FACULTY"] } },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          accountType: true,
          email: true,
          phone: true,
          studentOrStaffId: true,
          rollNumber: true,
          department: true,
          walletBalance: true,
          loyaltyPoints: true,
          _count: { select: { orders: true } },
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
    const totalWalletLiability = wallets.reduce((s, w) => s + w.walletBalance, 0);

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
        totalWalletLiability,
        paidCount: paidOrders.length,
        unpaidCount: unpaidOrders.length,
      },
      paymentMethods: Array.from(methodMap.values()),
      branchLedger: Array.from(branchMap.values()),
      orders,
      wallets,
    });
  } catch (error) {
    console.error("GET /api/accounts error:", error);
    return NextResponse.json(
      { error: "Failed to load accounts portal data." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ACCOUNTS") {
      return NextResponse.json(
        { error: "Only Accounts Portal officers can recharge campus wallets." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const action = body?.action;

    if (action === "recharge-wallet") {
      const customerId = String(body?.customerId ?? "").trim();
      const amount = Number(body?.amount);

      if (!customerId) {
        return NextResponse.json(
          { error: "Customer id is required." },
          { status: 400 }
        );
      }
      if (!Number.isFinite(amount) || amount <= 0 || amount > 50000) {
        return NextResponse.json(
          { error: "Recharge amount must be between ₹1 and ₹50,000." },
          { status: 400 }
        );
      }

      const target = await prisma.customer.findUnique({
        where: { id: customerId },
      });
      if (!target) {
        return NextResponse.json(
          { error: "Campus account not found." },
          { status: 404 }
        );
      }

      const updated = await prisma.customer.update({
        where: { id: customerId },
        data: { walletBalance: { increment: amount } },
        select: {
          id: true,
          name: true,
          accountType: true,
          department: true,
          walletBalance: true,
          studentOrStaffId: true,
        },
      });

      await notifyCustomer({
        recipientId: updated.id,
        title: `Campus Wallet Credited (+₹${Math.round(amount)})`,
        message: `Added by ${session.name} (Accounts Portal). New balance: ₹${Math.round(updated.walletBalance)}.`,
        category: "WALLET",
        link: "/",
      });

      if (updated.department) {
        await notifyRoles({
          accountTypes: ["DEPARTMENT"],
          department: updated.department,
          title: `Department Wallet Top-Up • ${updated.name}`,
          message: `+₹${Math.round(amount)} credited via Accounts Portal.`,
          category: "WALLET",
          link: "/department-portal",
        });
      }

      return NextResponse.json({ customer: updated });
    }

    return NextResponse.json({ error: "Invalid accounts action." }, { status: 400 });
  } catch (error) {
    console.error("POST /api/accounts error:", error);
    return NextResponse.json(
      { error: "Failed to process accounts operation." },
      { status: 500 }
    );
  }
}
