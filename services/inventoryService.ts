import { InventoryStatus } from "@prisma/client";
import { prisma } from "@/lib/db";

function computeStockStatus(quantity: number, minThreshold: number): InventoryStatus {
  if (quantity <= 0) return "OUT_OF_STOCK";
  if (quantity <= minThreshold) return "LOW_STOCK";
  return "IN_STOCK";
}

export async function getInventory(branchId?: string) {
  return prisma.inventory.findMany({
    where: branchId ? { branchId } : undefined,
    orderBy: [{ status: "desc" }, { itemName: "asc" }],
  });
}

export async function getInventoryItemById(id: string) {
  return prisma.inventory.findUnique({ where: { id } });
}

export async function createInventoryItem(data: {
  branchId: string;
  itemName: string;
  sku?: string;
  category: string;
  quantity: number;
  unit: string;
  minThreshold: number;
  costPerUnit: number;
  supplier?: string;
}) {
  const quantity = Math.max(0, Number(data.quantity));
  const minThreshold = Math.max(0, Number(data.minThreshold));
  return prisma.inventory.create({
    data: {
      branchId: data.branchId,
      itemName: data.itemName.trim(),
      sku: data.sku?.trim() || null,
      category: data.category.trim(),
      quantity,
      unit: data.unit.trim(),
      minThreshold,
      costPerUnit: Math.max(0, Number(data.costPerUnit)),
      supplier: data.supplier?.trim() || null,
      status: computeStockStatus(quantity, minThreshold),
      lastRestocked: new Date(),
    },
  });
}

export async function updateInventoryStock(
  id: string,
  updates:
    | number
    | {
        quantity?: number;
        itemName?: string;
        category?: string;
        unit?: string;
        minThreshold?: number;
        costPerUnit?: number;
        supplier?: string | null;
      }
) {
  const existing = await prisma.inventory.findUnique({ where: { id } });
  if (!existing) throw new Error("Inventory item not found.");

  const data = typeof updates === "number" ? { quantity: updates } : updates;
  const nextQty =
    data.quantity !== undefined ? Math.max(0, Number(data.quantity)) : existing.quantity;
  const nextThreshold =
    data.minThreshold !== undefined
      ? Math.max(0, Number(data.minThreshold))
      : existing.minThreshold;

  return prisma.inventory.update({
    where: { id },
    data: {
      ...(data.itemName ? { itemName: data.itemName.trim() } : {}),
      ...(data.category ? { category: data.category.trim() } : {}),
      ...(data.unit ? { unit: data.unit.trim() } : {}),
      ...(data.costPerUnit !== undefined
        ? { costPerUnit: Math.max(0, Number(data.costPerUnit)) }
        : {}),
      ...(data.supplier !== undefined
        ? { supplier: data.supplier ? data.supplier.trim() : null }
        : {}),
      minThreshold: nextThreshold,
      quantity: nextQty,
      status: computeStockStatus(nextQty, nextThreshold),
      lastRestocked: nextQty > existing.quantity ? new Date() : existing.lastRestocked,
    },
  });
}

export async function deleteInventoryItem(id: string) {
  return prisma.inventory.delete({ where: { id } });
}
