import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyRoles } from "@/services/notificationService";

export const dynamic = "force-dynamic";
import {
  createInventoryItem,
  deleteInventoryItem,
  getInventory,
  getInventoryItemById,
  updateInventoryStock,
} from "@/services/inventoryService";

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "CANTEEN_MANAGER" || !session.branchId) {
      return NextResponse.json(
        { error: "Only Canteen Managers can view inventory for their assigned canteen." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const requestedBranchId = searchParams.get("branchId") || undefined;
    if (requestedBranchId && requestedBranchId !== session.branchId) {
      return NextResponse.json(
        { error: "You can only access your own canteen's inventory." },
        { status: 403 }
      );
    }

    const items = await getInventory(session.branchId);
    return NextResponse.json({ items });
  } catch (error) {
    console.error("GET /api/inventory error:", error);
    return NextResponse.json({ error: "Failed to fetch inventory." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "CANTEEN_MANAGER" || !session.branchId) {
      return NextResponse.json(
        { error: "Only Canteen Managers can add inventory items to their assigned canteen." },
        { status: 403 }
      );
    }

    const body = await req.json();
    if (body?.branchId && String(body.branchId) !== session.branchId) {
      return NextResponse.json(
        { error: "You cannot add inventory items to another canteen." },
        { status: 403 }
      );
    }

    const itemName = String(body?.itemName ?? "").trim();
    if (!itemName) {
      return NextResponse.json(
        { error: "Item name is required." },
        { status: 400 }
      );
    }

    const existing = await prisma.inventory.findUnique({
      where: {
        branchId_itemName: {
          branchId: session.branchId,
          itemName,
        },
      },
    });
    if (existing) {
      return NextResponse.json(
        { error: `"${itemName}" already exists in your canteen's inventory.` },
        { status: 400 }
      );
    }

    const item = await createInventoryItem({
      branchId: session.branchId,
      itemName,
      sku: body.sku ? String(body.sku) : undefined,
      category: String(body.category || "General"),
      quantity: Number(body.quantity || 0),
      unit: String(body.unit || "pcs"),
      minThreshold: Number(body.minThreshold || 5),
      costPerUnit: Number(body.costPerUnit || 0),
      supplier: body.supplier ? String(body.supplier) : undefined,
    });

    if (item.status === "LOW_STOCK" || item.status === "OUT_OF_STOCK") {
      await notifyRoles({
        accountTypes: ["CANTEEN_MANAGER", "CAFETERIA_STAFF"],
        branchId: session.branchId,
        scopeBranchId: session.branchId,
        title: `${item.status === "OUT_OF_STOCK" ? "Out of Stock" : "Low Stock Alert"}: ${item.itemName}`,
        message: `Remaining quantity: ${item.quantity} ${item.unit} (threshold: ${item.minThreshold} ${item.unit}).`,
        category: "INVENTORY",
        link: "/inventory",
      });
    }

    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    console.error("POST /api/inventory error:", error);
    return NextResponse.json({ error: "Failed to add inventory item." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "CANTEEN_MANAGER" || !session.branchId) {
      return NextResponse.json(
        { error: "Only Canteen Managers can update inventory." },
        { status: 403 }
      );
    }

    const body = await req.json();
    if (!body?.id) {
      return NextResponse.json(
        { error: "Inventory id is required." },
        { status: 400 }
      );
    }

    const existing = await getInventoryItemById(String(body.id));
    if (!existing) {
      return NextResponse.json({ error: "Inventory item not found." }, { status: 404 });
    }
    if (existing.branchId !== session.branchId) {
      return NextResponse.json(
        { error: "You do not have access to another canteen's inventory." },
        { status: 403 }
      );
    }

    const item = await updateInventoryStock(existing.id, {
      ...(body.quantity !== undefined ? { quantity: Number(body.quantity) } : {}),
      ...(body.itemName ? { itemName: String(body.itemName) } : {}),
      ...(body.category ? { category: String(body.category) } : {}),
      ...(body.unit ? { unit: String(body.unit) } : {}),
      ...(body.minThreshold !== undefined
        ? { minThreshold: Number(body.minThreshold) }
        : {}),
      ...(body.costPerUnit !== undefined
        ? { costPerUnit: Number(body.costPerUnit) }
        : {}),
      ...(body.supplier !== undefined
        ? { supplier: body.supplier ? String(body.supplier) : null }
        : {}),
    });

    if (item.status === "LOW_STOCK" || item.status === "OUT_OF_STOCK") {
      await notifyRoles({
        accountTypes: ["CANTEEN_MANAGER", "CAFETERIA_STAFF"],
        branchId: session.branchId,
        scopeBranchId: session.branchId,
        title: `${item.status === "OUT_OF_STOCK" ? "Out of Stock" : "Low Stock Alert"}: ${item.itemName}`,
        message: `Updated stock: ${item.quantity} ${item.unit} (minimum threshold ${item.minThreshold} ${item.unit}).`,
        category: "INVENTORY",
        link: "/inventory",
      });
    }

    return NextResponse.json({ item });
  } catch (error) {
    console.error("PATCH /api/inventory error:", error);
    return NextResponse.json({ error: "Failed to update inventory." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "CANTEEN_MANAGER" || !session.branchId) {
      return NextResponse.json(
        { error: "Only Canteen Managers can remove inventory items." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Inventory id is required." }, { status: 400 });
    }

    const existing = await getInventoryItemById(id);
    if (!existing) {
      return NextResponse.json({ error: "Inventory item not found." }, { status: 404 });
    }
    if (existing.branchId !== session.branchId) {
      return NextResponse.json(
        { error: "You do not have access to another canteen's inventory." },
        { status: 403 }
      );
    }

    await deleteInventoryItem(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/inventory error:", error);
    return NextResponse.json({ error: "Failed to delete inventory item." }, { status: 500 });
  }
}
