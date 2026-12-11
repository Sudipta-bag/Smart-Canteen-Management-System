import { NextRequest, NextResponse } from "next/server";
import { PaymentMethod } from "@prisma/client";
import { getServerSession } from "@/lib/auth";
import { getBillingOverview, settleOrderPayment } from "@/services/billingService";
import { getOrderById } from "@/services/orderService";
import { notifyCustomer, notifyRoles } from "@/services/notificationService";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession();
    if (
      !session ||
      (session.role !== "ADMIN" &&
        session.role !== "CANTEEN_MANAGER" &&
        session.role !== "CAFETERIA_STAFF" &&
        session.role !== "ACCOUNTS")
    ) {
      return NextResponse.json(
        { error: "Unauthorized to access billing data." },
        { status: 403 }
      );
    }

    if (
      session.role === "CANTEEN_MANAGER" ||
      session.role === "CAFETERIA_STAFF"
    ) {
      if (!session.branchId) {
        return NextResponse.json(
          { error: "Staff account is not assigned to any canteen." },
          { status: 403 }
        );
      }
      const billing = await getBillingOverview(session.branchId);
      return NextResponse.json(billing);
    }

    const billing = await getBillingOverview();
    return NextResponse.json(billing);
  } catch (error) {
    console.error("GET /api/billing error:", error);
    return NextResponse.json({ error: "Failed to fetch billing data." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (
      !session ||
      (session.role !== "ADMIN" &&
        session.role !== "CANTEEN_MANAGER" &&
        session.role !== "CAFETERIA_STAFF" &&
        session.role !== "ACCOUNTS")
    ) {
      return NextResponse.json(
        { error: "Unauthorized to settle invoices." },
        { status: 403 }
      );
    }

    const body = await req.json();
    if (!body?.orderId || !body?.paymentMethod) {
      return NextResponse.json(
        { error: "orderId and paymentMethod are required." },
        { status: 400 }
      );
    }

    if (
      session.role === "CANTEEN_MANAGER" ||
      session.role === "CAFETERIA_STAFF"
    ) {
      if (!session.branchId) {
        return NextResponse.json(
          { error: "Staff account is not assigned to any canteen." },
          { status: 403 }
        );
      }
      const existing = await getOrderById(String(body.orderId));
      if (!existing) {
        return NextResponse.json({ error: "Order not found." }, { status: 404 });
      }
      if (existing.branchId !== session.branchId) {
        return NextResponse.json(
          { error: "You cannot settle invoices for another canteen." },
          { status: 403 }
        );
      }
    }

    const order = await settleOrderPayment(
      String(body.orderId),
      body.paymentMethod as PaymentMethod
    );

    if (order.customerId) {
      await notifyCustomer({
        recipientId: order.customerId,
        branchId: order.branchId,
        title: `Payment Settled • ${order.orderNumber}`,
        message: `₹${Math.round(order.totalAmount)} invoice marked PAID via ${order.paymentMethod || body.paymentMethod}.`,
        category: "BILLING",
        link: "/?myOrders=1",
      });
    }

    if (order.branchId) {
      await notifyRoles({
        accountTypes: ["CANTEEN_MANAGER"],
        branchId: order.branchId,
        scopeBranchId: order.branchId,
        excludeRecipientId: session.customerId,
        title: `Invoice Settled • ${order.orderNumber}`,
        message: `₹${Math.round(order.totalAmount)} settled via ${body.paymentMethod}.`,
        category: "BILLING",
        link: "/billing",
      });
    }

    await notifyRoles({
      accountTypes: ["ACCOUNTS"],
      branchId: order.branchId,
      excludeRecipientId: session.customerId,
      title: `Ledger Settlement • ${order.orderNumber}`,
      message: `₹${Math.round(order.totalAmount)} invoice settled by ${session.name}.`,
      category: "BILLING",
      link: "/accounts",
    });

    return NextResponse.json({ order });
  } catch (error) {
    console.error("PATCH /api/billing error:", error);
    return NextResponse.json({ error: "Failed to settle invoice." }, { status: 500 });
  }
}
