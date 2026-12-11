import { NextRequest, NextResponse } from "next/server";
import { OrderStatus } from "@prisma/client";
import { getServerSession } from "@/lib/auth";
import {
  createOrder,
  getOrderById,
  getOrders,
  updateOrderStatus,
} from "@/services/orderService";
import { notifyCustomer, notifyRoles } from "@/services/notificationService";
import { prisma } from "@/lib/db";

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
      const orders = await getOrders({
        branchId: session.branchId,
        status,
      });
      return NextResponse.json({ orders });
    }

    if (session.role === "CUSTOMER" || mine) {
      const orders = await getOrders({
        customerId: session.customerId,
        branchId: requestedBranchId,
        status,
      });
      return NextResponse.json({ orders });
    }

    const orders = await getOrders({
      branchId: requestedBranchId,
      status,
    });
    return NextResponse.json({ orders });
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

    const order = await createOrder({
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

    const branchLabel = order.branch?.name || "Campus Canteen";
    const totalLabel = `₹${Math.round(order.totalAmount)}`;
    const itemCount = order.items.reduce((s, it) => s + it.quantity, 0);
    const isCashDue = order.paymentMethod === "CASH" && order.paymentStatus === "UNPAID";

    if (order.customerId) {
      await notifyCustomer({
        recipientId: order.customerId,
        branchId: order.branchId,
        title: isCashDue
          ? `Order Confirmed (Cash Due) • ${order.orderNumber}`
          : `Order Confirmed & Paid • ${order.orderNumber}`,
        message: isCashDue
          ? `Pay ${totalLabel} cash at ${branchLabel} counter (${itemCount} ${itemCount === 1 ? "item" : "items"}). Token: ${order.couponToken || order.orderNumber}.`
          : `${totalLabel} paid via UPI (${itemCount} ${itemCount === 1 ? "item" : "items"}) at ${branchLabel}. Token: ${order.couponToken || order.orderNumber}.`,
        category: "ORDER",
        link: "/?myOrders=1",
      });

      const cust = await prisma.customer.findUnique({
        where: { id: order.customerId },
        select: { department: true, name: true },
      });
      if (cust?.department) {
        await notifyRoles({
          accountTypes: ["DEPARTMENT"],
          department: cust.department,
          excludeRecipientId: order.customerId,
          branchId: order.branchId,
          title: `Department Meal Order • ${order.orderNumber}`,
          message: `${cust.name} ordered ${totalLabel} from ${branchLabel}.`,
          category: "ORDER",
          link: "/department-portal",
        });
      }
    }

    if (order.branchId) {
      await notifyRoles({
        accountTypes: ["CANTEEN_MANAGER"],
        branchId: order.branchId,
        scopeBranchId: order.branchId,
        title: `New Order ${order.orderNumber} • ${totalLabel}`,
        message: `${order.orderType === "DINE_IN" ? "Dine-In" : "Takeaway"} order (${itemCount} items) via ${order.paymentMethod || "UPI"}.`,
        category: "ORDER",
        link: "/orders",
      });
      await notifyRoles({
        accountTypes: ["CAFETERIA_STAFF"],
        branchId: order.branchId,
        scopeBranchId: order.branchId,
        title: `Kitchen Prep Needed • ${order.orderNumber}`,
        message: `${itemCount} ${itemCount === 1 ? "dish" : "dishes"} queued for ${order.orderType === "DINE_IN" ? "Dine-In" : "Counter Pickup"}.`,
        category: "KITCHEN",
        link: "/kitchen",
      });
    }

    await notifyRoles({
      accountTypes: ["ACCOUNTS"],
      branchId: order.branchId,
      title: isCashDue
        ? `Cash Due at Counter • ${order.orderNumber}`
        : `UPI Payment Received • ${order.orderNumber}`,
      message: isCashDue
        ? `${totalLabel} cash order placed at ${branchLabel} (pending counter collection).`
        : `${totalLabel} collected at ${branchLabel} via UPI.`,
      category: "BILLING",
      link: "/accounts",
    });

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

    if (order.customerId && statusMessages[order.status]) {
      await notifyCustomer({
        recipientId: order.customerId,
        branchId: order.branchId,
        title: statusMessages[order.status].title,
        message: statusMessages[order.status].message,
        category: order.status === "READY" ? "KITCHEN" : "ORDER",
        link: "/?myOrders=1",
      });
    }

    if (order.branchId && session.role === "CAFETERIA_STAFF") {
      await notifyRoles({
        accountTypes: ["CANTEEN_MANAGER"],
        branchId: order.branchId,
        scopeBranchId: order.branchId,
        excludeRecipientId: session.customerId,
        title: `Order ${order.orderNumber} → ${order.status}`,
        message: `Cafeteria counter updated order status to ${order.status}.`,
        category: "KITCHEN",
        link: "/orders",
      });
    } else if (
      order.branchId &&
      (session.role === "CANTEEN_MANAGER" || session.role === "ADMIN") &&
      order.status === "CANCELLED"
    ) {
      await notifyRoles({
        accountTypes: ["CAFETERIA_STAFF"],
        branchId: order.branchId,
        scopeBranchId: order.branchId,
        excludeRecipientId: session.customerId,
        title: `Order Cancelled • ${order.orderNumber}`,
        message: `Remove ${order.orderNumber} from active kitchen prep queue.`,
        category: "KITCHEN",
        link: "/kitchen",
      });
    }

    return NextResponse.json({ order });
  } catch (error) {
    console.error("PATCH /api/orders error:", error);
    return NextResponse.json({ error: "Failed to update order." }, { status: 500 });
  }
}
