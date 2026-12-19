import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { getOrderDetails } from "@/services/orderService";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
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
    const order = await getOrderDetails(decodeURIComponent(id));
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    if (session.role === "CUSTOMER" && order.customerId !== session.customerId) {
      return NextResponse.json(
        { error: "You can only view your own orders." },
        { status: 403 }
      );
    }

    if (
      (session.role === "CANTEEN_MANAGER" ||
        session.role === "CAFETERIA_STAFF") &&
      order.branchId !== session.branchId
    ) {
      return NextResponse.json(
        { error: "You can only view orders for your assigned canteen." },
        { status: 403 }
      );
    }

    return NextResponse.json({ order });
  } catch (error) {
    console.error("GET /api/orders/[id] error:", error);
    return NextResponse.json(
      { error: "Failed to fetch order details." },
      { status: 500 }
    );
  }
}
