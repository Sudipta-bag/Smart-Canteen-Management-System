import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { resolveDishImage } from "@/lib/dishPhotos";
import { notifyRoles } from "@/services/notificationService";

export const dynamic = "force-dynamic";
import {
  createMenuItem,
  deleteMenuItem,
  getBranches,
  getMenuItemById,
  getMenuItems,
  updateMenuItem,
} from "@/services/menuService";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();
    const { searchParams } = new URL(req.url);
    const requestedBranchId = searchParams.get("branchId") || undefined;
    const category = searchParams.get("category") || undefined;
    const includeUnavailable = searchParams.get("all") === "true";

    if (session?.role === "CANTEEN_MANAGER" || session?.role === "CAFETERIA_STAFF") {
      if (!session.branchId) {
        return NextResponse.json(
          { error: "Staff account is not assigned to any canteen." },
          { status: 403 }
        );
      }
      if (requestedBranchId && requestedBranchId !== session.branchId) {
        return NextResponse.json(
          { error: "You can only access your own canteen's menu." },
          { status: 403 }
        );
      }
      const [branches, items] = await Promise.all([
        getBranches(session.branchId),
        getMenuItems({
          branchId: session.branchId,
          category,
          includeUnavailable,
        }),
      ]);
      return NextResponse.json({ branches, items });
    }

    const [branches, items] = await Promise.all([
      getBranches(),
      getMenuItems({ branchId: requestedBranchId, category, includeUnavailable }),
    ]);

    return NextResponse.json({ branches, items });
  } catch (error) {
    console.error("GET /api/menu error:", error);
    return NextResponse.json({ error: "Failed to load menu." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "CANTEEN_MANAGER" || !session.branchId) {
      return NextResponse.json(
        { error: "Only Canteen Managers can add menu items to their assigned canteen." },
        { status: 403 }
      );
    }

    const body = await req.json();
    if (body?.branchId && String(body.branchId) !== session.branchId) {
      return NextResponse.json(
        { error: "You cannot add menu items to another canteen." },
        { status: 403 }
      );
    }

    if (!body?.name || !body?.category || body?.price === undefined) {
      return NextResponse.json(
        { error: "Name, category, and price are required." },
        { status: 400 }
      );
    }

    const dishName = String(body.name).trim();
    const iconKey = body.iconKey ? String(body.iconKey) : "dish";
    const explicitImage =
      typeof body.image === "string" && body.image.trim()
        ? body.image.trim()
        : null;

    const created = await createMenuItem({
      name: dishName,
      description: body.description ? String(body.description).trim() : undefined,
      category: String(body.category).trim(),
      price: Number(body.price),
      isVeg: body.isVeg ?? true,
      prepTimeMins: body.prepTimeMins ? Number(body.prepTimeMins) : 10,
      branchId: session.branchId,
      iconKey,
      image: resolveDishImage(iconKey, explicitImage, dishName),
    });

    await notifyRoles({
      accountTypes: ["CAFETERIA_STAFF"],
      branchId: session.branchId,
      scopeBranchId: session.branchId,
      excludeRecipientId: session.customerId,
      title: `New Dish Added: ${created.name}`,
      message: `${created.category} • ₹${Math.round(created.price)} added to canteen menu.`,
      category: "MENU",
      link: "/kitchen",
    });

    return NextResponse.json({ item: created }, { status: 201 });
  } catch (error) {
    console.error("POST /api/menu error:", error);
    return NextResponse.json({ error: "Failed to create menu item." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "CANTEEN_MANAGER" || !session.branchId) {
      return NextResponse.json(
        { error: "Only Canteen Managers can modify menu items." },
        { status: 403 }
      );
    }

    const body = await req.json();
    if (!body?.id) {
      return NextResponse.json({ error: "Menu item id is required." }, { status: 400 });
    }

    const existing = await getMenuItemById(String(body.id));
    if (!existing || existing.isArchived) {
      return NextResponse.json({ error: "Menu item not found." }, { status: 404 });
    }
    if (existing.branchId !== session.branchId) {
      return NextResponse.json(
        { error: "You do not have access to modify another canteen's menu." },
        { status: 403 }
      );
    }

    const updated = await updateMenuItem(String(body.id), {
      ...(typeof body.isAvailable === "boolean" ? { isAvailable: body.isAvailable } : {}),
      ...(body.price !== undefined ? { price: Number(body.price) } : {}),
      ...(body.name ? { name: String(body.name).trim() } : {}),
      ...(body.category ? { category: String(body.category).trim() } : {}),
      ...(body.description !== undefined
        ? { description: body.description ? String(body.description).trim() : null }
        : {}),
      ...(typeof body.isVeg === "boolean" ? { isVeg: body.isVeg } : {}),
      ...(body.prepTimeMins !== undefined
        ? { prepTimeMins: Math.max(1, Number(body.prepTimeMins)) }
        : {}),
      ...(body.image !== undefined
        ? { image: typeof body.image === "string" && body.image.trim() ? body.image.trim() : null }
        : {}),
    });

    if (typeof body.isAvailable === "boolean" && body.isAvailable !== existing.isAvailable) {
      await notifyRoles({
        accountTypes: ["CAFETERIA_STAFF"],
        branchId: session.branchId,
        scopeBranchId: session.branchId,
        excludeRecipientId: session.customerId,
        title: `${updated.name} Marked ${updated.isAvailable ? "Available" : "Unavailable"}`,
        message: `Counter menu status updated by Canteen Manager.`,
        category: "MENU",
        link: "/kitchen",
      });
    }

    return NextResponse.json({ item: updated });
  } catch (error) {
    console.error("PATCH /api/menu error:", error);
    return NextResponse.json({ error: "Failed to update menu item." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "CANTEEN_MANAGER" || !session.branchId) {
      return NextResponse.json(
        { error: "Only Canteen Managers can delete menu items." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Menu item id is required." }, { status: 400 });
    }

    const existing = await getMenuItemById(id);
    if (!existing || existing.isArchived) {
      return NextResponse.json({ error: "Menu item not found." }, { status: 404 });
    }
    if (existing.branchId !== session.branchId) {
      return NextResponse.json(
        { error: "You do not have access to delete another canteen's menu item." },
        { status: 403 }
      );
    }

    if (existing._count.orderItems > 0) {
      // Preserve order history integrity while removing from active canteen menu
      await updateMenuItem(id, { isArchived: true, isAvailable: false });
      return NextResponse.json({ ok: true, archived: true });
    }

    await deleteMenuItem(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/menu error:", error);
    return NextResponse.json({ error: "Failed to delete menu item." }, { status: 500 });
  }
}
