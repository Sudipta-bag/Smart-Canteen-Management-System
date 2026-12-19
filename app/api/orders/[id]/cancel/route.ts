import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { cancelCustomerOrder } from "@/services/orderService";
import { notifyCustomer, notifyRoles } from "@/services/notificationService";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const reason =
      typeof body?.reason === "string" ? body.reason.trim().slice(0, 160) : undefined;

    const order = await cancelCustomerOrder(
      decodeURIComponent(id),
      session.customerId,
      reason
    );

    const branchLabel = order.branch?.name || "Campus Canteen";
    const refundNote =
      order.paymentStatus === "REFUNDED"
        ? " Refund initiated to original UPI account."
        : "";

    const notifyTasks: Promise<unknown>[] = [];

    if (order.customerId) {
      notifyTasks.push(
        notifyCustomer({
          recipientId: order.customerId,
          branchId: order.branchId,
          title: `Order Cancelled • ${order.orderNumber}`,
          message: `Your order at ${branchLabel} has been cancelled.${refundNote}`,
          category: "ORDER",
          link: "/my-orders",
        })
      );
    }

    if (order.branchId) {
      notifyTasks.push(
        notifyRoles({
          accountTypes: ["CANTEEN_MANAGER"],
          branchId: order.branchId,
          scopeBranchId: order.branchId,
          title: `Customer Cancelled • ${order.orderNumber}`,
          message: `${order.customer?.name || "Customer"} cancelled ${order.orderNumber} at ${branchLabel}.${reason ? ` Reason: ${reason}` : ""}`,
          category: "ORDER",
          link: "/orders",
        }),
        notifyRoles({
          accountTypes: ["CAFETERIA_STAFF"],
          branchId: order.branchId,
          scopeBranchId: order.branchId,
          title: `Stop Prep • ${order.orderNumber}`,
          message: `Customer cancelled ${order.orderNumber}. Remove from kitchen queue.`,
          category: "KITCHEN",
          link: "/kitchen",
        })
      );
    }

    if (order.paymentStatus === "REFUNDED") {
      notifyTasks.push(
        notifyRoles({
          accountTypes: ["ACCOUNTS"],
          branchId: order.branchId,
          title: `UPI Refund Queued • ${order.orderNumber}`,
          message: `₹${Math.round(order.totalAmount)} marked REFUNDED for ${order.orderNumber} at ${branchLabel}.`,
          category: "BILLING",
          link: "/accounts",
        })
      );
    }

    await Promise.allSettled(notifyTasks);

    return NextResponse.json({ order });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to cancel order.";
    const status = message.includes("not found")
      ? 404
      : message.includes("only cancel")
      ? 403
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
