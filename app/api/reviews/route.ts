import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { getReviews, submitOrderReviews } from "@/services/reviewService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get("branchId") || undefined;
    const menuItemId = searchParams.get("menuItemId") || undefined;
    const orderId = searchParams.get("orderId") || undefined;
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Math.min(100, Math.max(1, Number(limitParam))) : 50;

    const data = await getReviews({
      branchId,
      menuItemId,
      orderId,
      limit,
    });

    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/reviews error:", error);
    return NextResponse.json(
      { error: "Failed to load reviews." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to submit a review." },
        { status: 401 }
      );
    }

    const body = await req.json();
    if (!body?.orderId) {
      return NextResponse.json(
        { error: "orderId is required." },
        { status: 400 }
      );
    }

    const result = await submitOrderReviews({
      orderId: String(body.orderId),
      customerId: session.customerId,
      branchRating:
        body.branchRating !== undefined && body.branchRating !== null
          ? Number(body.branchRating)
          : undefined,
      branchComment:
        typeof body.branchComment === "string" ? body.branchComment : undefined,
      branchTags: Array.isArray(body.branchTags)
        ? body.branchTags.map(String)
        : undefined,
      itemReviews: Array.isArray(body.itemReviews)
        ? body.itemReviews.map(
            (it: {
              menuItemId?: unknown;
              rating?: unknown;
              comment?: unknown;
            }) => ({
              menuItemId: String(it?.menuItemId ?? ""),
              rating: Number(it?.rating),
              comment:
                typeof it?.comment === "string" ? it.comment : undefined,
            })
          )
        : undefined,
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save review.";
    console.error("POST /api/reviews error:", error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
