import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import {
  createUpiCampaign,
  deleteUpiCampaign,
  listUpiCampaignsAndTelemetry,
  toggleUpiCampaign,
} from "@/services/upiRecommendationService";

export const dynamic = "force-dynamic";

async function requireCampaignManager() {
  const session = await getServerSession();
  if (!session) return null;
  if (session.role === "ADMIN") {
    return { session, scopedBranchId: null as string | null };
  }
  if (session.role === "CANTEEN_MANAGER" && session.branchId) {
    return { session, scopedBranchId: session.branchId };
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireCampaignManager();
    if (!auth) {
      return NextResponse.json(
        { error: "Only Admins or Canteen Managers can view UPI campaigns." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month");
    const requestedBranchId = searchParams.get("branchId");
    if (
      auth.scopedBranchId &&
      requestedBranchId &&
      requestedBranchId !== auth.scopedBranchId
    ) {
      return NextResponse.json(
        { error: "You can only view UPI campaigns for your own canteen." },
        { status: 403 }
      );
    }

    const data = await listUpiCampaignsAndTelemetry(month, auth.scopedBranchId);
    return NextResponse.json({
      ...data,
      scopedBranchId: auth.scopedBranchId,
    });
  } catch (error) {
    console.error("GET /api/payments/campaigns error:", error);
    return NextResponse.json(
      { error: "Failed to load UPI campaigns." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireCampaignManager();
    if (!auth) {
      return NextResponse.json(
        { error: "Only Admins or Canteen Managers can create UPI campaigns." },
        { status: 403 }
      );
    }

    const body = await req.json();
    if (
      auth.scopedBranchId &&
      body?.branchId &&
      String(body.branchId) !== auth.scopedBranchId
    ) {
      return NextResponse.json(
        { error: "You can only create UPI offers for your own canteen." },
        { status: 403 }
      );
    }

    const campaign = await createUpiCampaign({
      branchId: auth.scopedBranchId ?? (body?.branchId ? String(body.branchId) : null),
      upiApp: String(body?.upiApp || ""),
      title: String(body?.title || ""),
      subtitle:
        body?.subtitle !== undefined ? String(body.subtitle) : undefined,
      badgeText:
        body?.badgeText !== undefined ? String(body.badgeText) : undefined,
      cashbackAmount:
        body?.cashbackAmount !== undefined ? Number(body.cashbackAmount) : 0,
      minOrderAmount:
        body?.minOrderAmount !== undefined ? Number(body.minOrderAmount) : 0,
      priorityBoost:
        body?.priorityBoost !== undefined ? Number(body.priorityBoost) : 0,
      activeMonth:
        body?.activeMonth !== undefined && body.activeMonth !== null
          ? String(body.activeMonth)
          : null,
      isActive: typeof body?.isActive === "boolean" ? body.isActive : true,
    });

    return NextResponse.json({ ok: true, campaign }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create campaign.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireCampaignManager();
    if (!auth) {
      return NextResponse.json(
        { error: "Only Admins or Canteen Managers can update UPI campaigns." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const id = String(body?.id || "").trim();
    if (!id || typeof body?.isActive !== "boolean") {
      return NextResponse.json(
        { error: "Campaign id and isActive boolean are required." },
        { status: 400 }
      );
    }

    const campaign = await toggleUpiCampaign(
      id,
      body.isActive,
      auth.scopedBranchId
    );
    return NextResponse.json({ ok: true, campaign });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update campaign.";
    const status = message.includes("own canteen") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireCampaignManager();
    if (!auth) {
      return NextResponse.json(
        { error: "Only Admins or Canteen Managers can delete UPI campaigns." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id")?.trim();
    if (!id) {
      return NextResponse.json(
        { error: "Campaign id is required." },
        { status: 400 }
      );
    }

    await deleteUpiCampaign(id, auth.scopedBranchId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete campaign.";
    const status = message.includes("own canteen") ? 403 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
