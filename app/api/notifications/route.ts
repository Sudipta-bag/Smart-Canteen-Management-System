import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import {
  deleteNotificationsForUser,
  getNotificationsForUser,
  markNotificationsRead,
} from "@/services/notificationService";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to view notifications." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const limitParam = Number(searchParams.get("limit") || 30);
    const limit = Number.isFinite(limitParam)
      ? Math.min(Math.max(limitParam, 1), 100)
      : 30;

    const data = await getNotificationsForUser(session.customerId, limit);
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/notifications error:", error);
    return NextResponse.json(
      { error: "Failed to load notifications." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to update notifications." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const markAll = Boolean(body?.markAll);
    const id = typeof body?.id === "string" ? body.id.trim() : undefined;

    if (!markAll && !id) {
      return NextResponse.json(
        { error: "Provide notification id or markAll: true." },
        { status: 400 }
      );
    }

    const result = await markNotificationsRead(
      session.customerId,
      markAll ? undefined : id
    );

    if (id && !markAll && result.updated === 0) {
      return NextResponse.json(
        { error: "Notification not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      updated: result.updated,
      unreadCount: result.unreadCount,
    });
  } catch (error) {
    console.error("PATCH /api/notifications error:", error);
    return NextResponse.json(
      { error: "Failed to update notifications." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to delete notifications." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id") || undefined;
    const clearReadOnly = searchParams.get("clearRead") === "true";

    const result = await deleteNotificationsForUser(session.customerId, {
      notificationId: id,
      clearReadOnly,
    });

    return NextResponse.json({
      ok: true,
      deleted: result.deleted,
      unreadCount: result.unreadCount,
    });
  } catch (error) {
    console.error("DELETE /api/notifications error:", error);
    return NextResponse.json(
      { error: "Failed to clear notifications." },
      { status: 500 }
    );
  }
}
