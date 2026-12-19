import { NextRequest, NextResponse } from "next/server";
import { OrderStatus } from "@prisma/client";
import { getServerSession } from "@/lib/auth";
import {
  createOrder,
  getOrderById,
  getOrders,
  getOrderSummary,
  OrderStatusGroup,
  updateOrderStatus,
} from "@/services/orderService";
import { notifyCustomer, notifyRoles } from "@/services/notificationService";
import { prisma } from "@/lib/db";
import { coalesceIdempotentRequest } from "@/lib/idempotency";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const mine = searchParams.get("mine") === "true";
    const requestedBranchId = searchParams.get("branchId") || undefined;
    const status = (searchParams.get("status") as OrderStatus | null) || undefined;
    const statusGroup =
      (searchParams.get("statusGroup")?.toUpperCase() as OrderStatusGroup | null) ||
      undefined;
    const search = searchParams.get("search") || undefined;
    const dateFrom = searchParams.get("dateFrom") || undefined;
    const dateTo = searchParams.get("dateTo") || undefined;
    const includeSummary = searchParams.get("summary") === "true";
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : undefined;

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
          { error: "You can only view orders for your own canteen." },
          { status: 403 }
        );
      }
      const [orders, summary] = await Promise.all([
        getOrders({
          branchId: session.branchId,
          status,
          statusGroup,
          search,
          dateFrom,
          dateTo,
          limit: limit && Number.isFinite(limit) ? limit : undefined,
        }),
        includeSummary
          ? getOrderSummary({ branchId: session.branchId })
          : Promise.resolve(undefined),
      ]);
      return NextResponse.json({ orders, ...(summary ? { summary } : {}) });
    }

    if (session.role === "CUSTOMER" || mine) {
      const [orders, summary] = await Promise.all([
        getOrders({
          customerId: session.customerId,
          branchId: requestedBranchId,
          status,
          statusGroup,
          search,
          dateFrom,
          dateTo,
          limit: limit && Number.isFinite(limit) ? limit : undefined,
        }),
        includeSummary
          ? getOrderSummary({ customerId: session.customerId })
          : Promise.resolve(undefined),
      ]);
      return NextResponse.json({ orders, ...(summary ? { summary } : {}) });
    }

    const [orders, summary] = await Promise.all([
      getOrders({
        branchId: requestedBranchId,
        status,
        statusGroup,
        search,
        dateFrom,
        dateTo,
        limit: limit && Number.isFinite(limit) ? limit : undefined,
      }),
      includeSummary
        ? getOrderSummary({ branchId: requestedBranchId })
        : Promise.resolve(undefined),
    ]);
    return NextResponse.json({ orders, ...(summary ? { summary } : {}) });
  } catch (error) {
    console.error("GET /api/orders error:", error);
    return NextResponse.json({ error: "Failed to fetch orders." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to place an order." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const customerId =
      session.role === "ADMIN" || session.role === "CANTEEN_MANAGER"
        ? body.customerId || session.customerId
        : session.customerId;

    const allowedMethods = new Set(["UPI", "CASH"]);
    const rawMethod = String(body.paymentMethod || "UPI").toUpperCase();
    if (!allowedMethods.has(rawMethod)) {
      return NextResponse.json(
        { error: "Only UPI Payment and Cash are supported." },
        { status: 400 }
      );
    }

    const rawIdem =
      (typeof body?.idempotencyKey === "string" && body.idempotencyKey.trim()) ||
      req.headers.get("x-idempotency-key")?.trim() ||
      (typeof body?.gatewayOrderId === "string" && body.gatewayOrderId.trim()) ||
      undefined;

    const order = await coalesceIdempotentRequest(
      rawIdem ? `order:${session.customerId}:${rawIdem}` : null,
      async () => {
        const createdOrder = await createOrder({
          branchId: body.branchId || undefined,
          customerId,
          tableId: body.tableId || undefined,
          orderType: body.orderType || "TAKEAWAY",
          paymentMethod: rawMethod as "UPI" | "CASH",
          gatewayOrderId:
            typeof body.gatewayOrderId === "string" ? body.gatewayOrderId : undefined,
          upiApp: typeof body.upiApp === "string" ? body.upiApp : undefined,
          upiId: typeof body.upiId === "string" ? body.upiId : undefined,
          notes: body.notes || undefined,
          items: body.items,
        });

        const branchLabel = createdOrder.branch?.name || "Campus Canteen";
        const totalLabel = `₹${Math.round(createdOrder.totalAmount)}`;
        const itemCount = createdOrder.items.reduce((s, it) => s + it.quantity, 0);
        const isCashDue =
          createdOrder.paymentMethod === "CASH" &&
          createdOrder.paymentStatus === "UNPAID";
        const isUpiUtrPending =
          createdOrder.paymentMethod === "UPI" &&
          createdOrder.paymentStatus === "UNPAID";

        const notifyTasks: Promise<unknown>[] = [];

        if (createdOrder.customerId) {
          notifyTasks.push(
            notifyCustomer({
              recipientId: createdOrder.customerId,
              branchId: createdOrder.branchId,
              title: isCashDue
                ? `Order Confirmed (Cash Due) • ${createdOrder.orderNumber}`
                : isUpiUtrPending
                ? `Order Placed (UTR Pending Verification) • ${createdOrder.orderNumber}`
                : `Order Confirmed & Paid • ${createdOrder.orderNumber}`,
              message: isCashDue
                ? `Pay ${totalLabel} cash at ${branchLabel} counter (${itemCount} ${itemCount === 1 ? "item" : "items"}). Token: ${createdOrder.couponToken || createdOrder.orderNumber}.`
                : isUpiUtrPending
                ? `UTR ${createdOrder.paymentTransaction?.transactionRef || ""} submitted for ${totalLabel} at ${branchLabel}. Counter will verify payment.`
                : `${totalLabel} paid via UPI (${itemCount} ${itemCount === 1 ? "item" : "items"}) at ${branchLabel}. Token: ${createdOrder.couponToken || createdOrder.orderNumber}.`,
              category: "ORDER",
              link: "/my-orders",
            })
          );

          notifyTasks.push(
            prisma.customer
              .findUnique({
                where: { id: createdOrder.customerId },
                select: { department: true, name: true },
              })
              .then((cust) => {
                if (!cust?.department) return;
                return notifyRoles({
                  accountTypes: ["DEPARTMENT"],
                  department: cust.department,
                  excludeRecipientId: createdOrder.customerId,
                  branchId: createdOrder.branchId,
                  title: `Department Meal Order • ${createdOrder.orderNumber}`,
                  message: `${cust.name} ordered ${totalLabel} from ${branchLabel}.`,
                  category: "ORDER",
                  link: "/department-portal",
                });
              })
          );
        }

        if (createdOrder.branchId) {
          notifyTasks.push(
            notifyRoles({
              accountTypes: ["CANTEEN_MANAGER"],
              branchId: createdOrder.branchId,
              scopeBranchId: createdOrder.branchId,
              title: `New Order ${createdOrder.orderNumber} • ${totalLabel}`,
              message: `${createdOrder.orderType === "DINE_IN" ? "Dine-In" : "Takeaway"} order (${itemCount} items) via ${createdOrder.paymentMethod || "UPI"}.`,
              category: "ORDER",
              link: "/orders",
            }),
            notifyRoles({
              accountTypes: ["CAFETERIA_STAFF"],
              branchId: createdOrder.branchId,
              scopeBranchId: createdOrder.branchId,
              title: `Kitchen Prep Needed • ${createdOrder.orderNumber}`,
              message: `${itemCount} ${itemCount === 1 ? "dish" : "dishes"} queued for ${createdOrder.orderType === "DINE_IN" ? "Dine-In" : "Counter Pickup"}.`,
              category: "KITCHEN",
              link: "/kitchen",
            })
          );
        }

        notifyTasks.push(
          notifyRoles({
            accountTypes: ["ACCOUNTS"],
            branchId: createdOrder.branchId,
            title: isCashDue
              ? `Cash Due at Counter • ${createdOrder.orderNumber}`
              : isUpiUtrPending
              ? `UPI UTR Pending Verification • ${createdOrder.orderNumber}`
              : `UPI Payment Received • ${createdOrder.orderNumber}`,
            message: isCashDue
              ? `${totalLabel} cash order placed at ${branchLabel} (pending counter collection).`
              : isUpiUtrPending
              ? `${totalLabel} UPI order with UTR ${createdOrder.paymentTransaction?.transactionRef || ""} awaiting verification at ${branchLabel}.`
              : `${totalLabel} collected at ${branchLabel} via UPI.`,
            category: "BILLING",
            link: "/accounts",
          })
        );

        await Promise.allSettled(notifyTasks);
        return createdOrder;
      }
    );

    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to place order.";
    console.error("POST /api/orders error:", error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (
      !session ||
      (session.role !== "CANTEEN_MANAGER" &&
        session.role !== "CAFETERIA_STAFF" &&
        session.role !== "ADMIN")
    ) {
      return NextResponse.json(
        { error: "Only Canteen or Cafeteria staff can update order status." },
        { status: 403 }
      );
    }

    const body = await req.json();
    if (!body?.id || !body?.status) {
      return NextResponse.json(
        { error: "Order id and status are required." },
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
      const existing = await getOrderById(String(body.id));
      if (!existing) {
        return NextResponse.json({ error: "Order not found." }, { status: 404 });
      }
      if (existing.branchId !== session.branchId) {
        return NextResponse.json(
          { error: "You cannot update orders from another canteen." },
          { status: 403 }
        );
      }
    }

    const order = await updateOrderStatus(String(body.id), body.status as OrderStatus);

    const branchLabel = order.branch?.name || "Campus Canteen";
    const statusMessages: Record<string, { title: string; message: string }> = {
      PREPARING: {
        title: `Preparing Order • ${order.orderNumber}`,
        message: `Kitchen at ${branchLabel} has started preparing your order.`,
      },
      READY: {
        title: `Ready for Pickup! • ${order.orderNumber}`,
        message: `Your meal at ${branchLabel} is ready! Show pass ${order.couponToken || order.orderNumber} at the counter.`,
      },
      SERVED: {
        title: `Order Served • ${order.orderNumber}`,
        message: `Your order at ${branchLabel} has been served. Enjoy your meal!`,
      },
      COMPLETED: {
        title: `Order Completed • ${order.orderNumber}`,
        message: `Order ${order.orderNumber} at ${branchLabel} is marked completed.`,
      },
      CANCELLED: {
        title: `Order Cancelled • ${order.orderNumber}`,
        message: `Order ${order.orderNumber} at ${branchLabel} was cancelled.`,
      },
    };

    const patchNotifyTasks: Promise<unknown>[] = [];

    if (order.customerId && statusMessages[order.status]) {
      patchNotifyTasks.push(
        notifyCustomer({
          recipientId: order.customerId,
          branchId: order.branchId,
          title: statusMessages[order.status].title,
          message: statusMessages[order.status].message,
          category: order.status === "READY" ? "KITCHEN" : "ORDER",
          link: "/?myOrders=1",
        })
      );
    }

    if (order.branchId && session.role === "CAFETERIA_STAFF") {
      patchNotifyTasks.push(
        notifyRoles({
          accountTypes: ["CANTEEN_MANAGER"],
          branchId: order.branchId,
          scopeBranchId: order.branchId,
          excludeRecipientId: session.customerId,
          title: `Order ${order.orderNumber} → ${order.status}`,
          message: `Cafeteria counter updated order status to ${order.status}.`,
          category: "KITCHEN",
          link: "/orders",
        })
      );
    } else if (
      order.branchId &&
      (session.role === "CANTEEN_MANAGER" || session.role === "ADMIN") &&
      order.status === "CANCELLED"
    ) {
      patchNotifyTasks.push(
        notifyRoles({
          accountTypes: ["CAFETERIA_STAFF"],
          branchId: order.branchId,
          scopeBranchId: order.branchId,
          excludeRecipientId: session.customerId,
          title: `Order Cancelled • ${order.orderNumber}`,
          message: `Remove ${order.orderNumber} from active kitchen prep queue.`,
          category: "KITCHEN",
          link: "/kitchen",
        })
      );
    }

    await Promise.allSettled(patchNotifyTasks);

    return NextResponse.json({ order });
  } catch (error) {
    console.error("PATCH /api/orders error:", error);
    const message =
      error instanceof Error ? error.message : "Failed to update order.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
