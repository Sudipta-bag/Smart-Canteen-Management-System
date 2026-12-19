import { NextRequest, NextResponse } from "next/server";
import { OrderType, PaymentMethod } from "@prisma/client";
import { getServerSession } from "@/lib/auth";
import {
  createPosOrder,
  getBillingOverview,
  settleOrderPayment,
} from "@/services/billingService";
import { getOrderById } from "@/services/orderService";
import { notifyCustomer, notifyRoles } from "@/services/notificationService";
import { coalesceIdempotentRequest } from "@/lib/idempotency";

export const dynamic = "force-dynamic";

const ALLOWED_PAYMENT_METHODS: PaymentMethod[] = [
  "CASH",
  "UPI",
  "CARD",
  "WALLET",
  "NET_BANKING",
];

export async function GET(req: NextRequest) {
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

    const { searchParams } = new URL(req.url);
    const requestedBranchId = searchParams.get("branchId") || undefined;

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
      if (requestedBranchId && requestedBranchId !== session.branchId) {
        return NextResponse.json(
          { error: "You can only access billing for your own canteen." },
          { status: 403 }
        );
      }
      const billing = await getBillingOverview(session.branchId);
      return NextResponse.json(billing);
    }

    const billing = await getBillingOverview(requestedBranchId);
    return NextResponse.json(billing);
  } catch (error) {
    console.error("GET /api/billing error:", error);
    return NextResponse.json(
      { error: "Failed to fetch billing data." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (
      !session ||
      (session.role !== "CANTEEN_MANAGER" &&
        session.role !== "CAFETERIA_STAFF") ||
      !session.branchId
    ) {
      return NextResponse.json(
        { error: "Only canteen counter staff can create walk-in POS bills." },
        { status: 403 }
      );
    }

    const body = await req.json();
    if (body?.branchId && String(body.branchId) !== session.branchId) {
      return NextResponse.json(
        { error: "You cannot create POS bills for another canteen." },
        { status: 403 }
      );
    }

    const method = String(body?.paymentMethod || "CASH").toUpperCase() as PaymentMethod;
    if (!ALLOWED_PAYMENT_METHODS.includes(method)) {
      return NextResponse.json(
        { error: "Invalid POS payment method." },
        { status: 400 }
      );
    }

    const orderType: OrderType =
      body?.orderType === "DINE_IN" ? "DINE_IN" : "TAKEAWAY";
    const collectNow = body?.collectNow !== false;
    const rawIdem =
      (typeof body?.idempotencyKey === "string" && body.idempotencyKey.trim()) ||
      req.headers.get("x-idempotency-key")?.trim() ||
      undefined;

    const order = await coalesceIdempotentRequest(
      rawIdem ? `pos:${session.branchId}:${rawIdem}` : null,
      async () => {
        const created = await createPosOrder({
          branchId: session.branchId!,
          tableId: typeof body?.tableId === "string" && body.tableId ? body.tableId : undefined,
          orderType,
          paymentMethod: method,
          collectNow,
          customerName:
            typeof body?.customerName === "string" ? body.customerName : undefined,
          notes: typeof body?.notes === "string" ? body.notes : undefined,
          items: Array.isArray(body?.items) ? body.items : [],
        });

        const totalLabel = `₹${Math.round(created.totalAmount)}`;
        const branchLabel = created.branch?.name || "Campus Canteen";

        await Promise.allSettled([
          notifyRoles({
            accountTypes: ["CANTEEN_MANAGER", "CAFETERIA_STAFF"],
            branchId: created.branchId,
            scopeBranchId: created.branchId,
            excludeRecipientId: session.customerId,
            title: `New Counter POS Order • ${created.orderNumber}`,
            message: `${totalLabel} (${created.paymentStatus}) at ${branchLabel}. Pass: ${created.couponToken || created.orderNumber}.`,
            category: "ORDER",
            link: "/kitchen",
          }),
          notifyRoles({
            accountTypes: ["ACCOUNTS"],
            branchId: created.branchId,
            excludeRecipientId: session.customerId,
            title: `POS Bill Created • ${created.orderNumber}`,
            message: `${totalLabel} ${created.paymentStatus} via ${method} at ${branchLabel}.`,
            category: "BILLING",
            link: "/accounts",
          }),
        ]);

        return created;
      }
    );

    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    console.error("POST /api/billing error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to create POS bill.";
    return NextResponse.json({ error: message }, { status: 400 });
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

    const paymentMethod = String(body.paymentMethod).toUpperCase() as PaymentMethod;
    if (!ALLOWED_PAYMENT_METHODS.includes(paymentMethod)) {
      return NextResponse.json(
        { error: "Invalid payment method." },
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

    const order = await coalesceIdempotentRequest(
      `settle:${String(body.orderId)}`,
      () => settleOrderPayment(String(body.orderId), paymentMethod),
      8_000
    );

    const notifyTasks: Promise<unknown>[] = [];

    if (order.customerId) {
      notifyTasks.push(
        notifyCustomer({
          recipientId: order.customerId,
          branchId: order.branchId,
          title: `Payment Settled • ${order.orderNumber}`,
          message: `₹${Math.round(order.totalAmount)} invoice marked PAID via ${order.paymentMethod || paymentMethod}.`,
          category: "BILLING",
          link: "/?myOrders=1",
        })
      );
    }

    if (order.branchId) {
      notifyTasks.push(
        notifyRoles({
          accountTypes: ["CANTEEN_MANAGER"],
          branchId: order.branchId,
          scopeBranchId: order.branchId,
          excludeRecipientId: session.customerId,
          title: `Invoice Settled • ${order.orderNumber}`,
          message: `₹${Math.round(order.totalAmount)} settled via ${paymentMethod}.`,
          category: "BILLING",
          link: "/billing",
        })
      );
    }

    notifyTasks.push(
      notifyRoles({
        accountTypes: ["ACCOUNTS"],
        branchId: order.branchId,
        excludeRecipientId: session.customerId,
        title: `Ledger Settlement • ${order.orderNumber}`,
        message: `₹${Math.round(order.totalAmount)} invoice settled by ${session.name}.`,
        category: "BILLING",
        link: "/accounts",
      })
    );

    await Promise.allSettled(notifyTasks);

    return NextResponse.json({ order });
  } catch (error) {
    console.error("PATCH /api/billing error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to settle invoice.";
    const status = message === "Order not found." ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
