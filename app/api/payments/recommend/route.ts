import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import {
  DevicePlatform,
  getUpiRecommendations,
} from "@/services/upiRecommendationService";

export const dynamic = "force-dynamic";

function parsePlatform(raw: string | null): DevicePlatform {
  if (raw === "android" || raw === "ios" || raw === "desktop") return raw;
  return "desktop";
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();
    const { searchParams } = new URL(req.url);

    const amount = Number(searchParams.get("amount") || "0");
    let branchId = searchParams.get("branchId");
    const platform = parsePlatform(searchParams.get("platform"));
    const month = searchParams.get("month");
    const installedRaw = searchParams.get("installedApps") || "";
    const installedApps = installedRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (
      session?.role === "CANTEEN_MANAGER" ||
      session?.role === "CAFETERIA_STAFF"
    ) {
      if (!session.branchId) {
        return NextResponse.json(
          { error: "Staff account is not assigned to any canteen." },
          { status: 403 }
        );
      }
      if (branchId && branchId !== session.branchId) {
        return NextResponse.json(
          { error: "You can only simulate UPI recommendations for your own canteen." },
          { status: 403 }
        );
      }
      branchId = session.branchId;
    }

    const recommendation = await getUpiRecommendations({
      customerId: session?.customerId ?? null,
      amount: Number.isFinite(amount) ? amount : 0,
      branchId,
      platform,
      installedApps,
      month,
    });

    return NextResponse.json(recommendation);
  } catch (error) {
    console.error("GET /api/payments/recommend error:", error);
    return NextResponse.json(
      { error: "Failed to compute UPI app recommendations." },
      { status: 500 }
    );
  }
}
