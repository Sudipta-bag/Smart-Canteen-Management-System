import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prepareReorderFromOrder } from "@/services/orderService";

export const dynamic = "force-dynamic";

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to reorder." },
        { status: 401 }
      );
    }

    const { id } = await params;
    const allowAnyOwner =
      session.role === "ADMIN" || session.role === "DEPARTMENT";

    const result = await prepareReorderFromOrder(
      decodeURIComponent(id),
      session.customerId,
      allowAnyOwner
    );

    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unable to prepare reorder.";
    const status = message.includes("not found")
      ? 404
      : message.includes("only reorder")
      ? 403
      : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
