import { InventoryStatus } from "@prisma/client";
import { prisma, runWriteTransaction } from "@/lib/db";

const INVENTORY_INCLUDE = {
  menuItem: { select: { id: true, name: true } },
} as const;

function computeStockStatus(quantity: number, minThreshold: number): InventoryStatus {
  if (quantity <= 0) return "OUT_OF_STOCK";
  if (quantity <= minThreshold) return "LOW_STOCK";
  return "IN_STOCK";
}

function sanitizeFiniteNonNeg(val: number, fieldName: string): number {
  const num = Number(val);
  if (!Number.isFinite(num)) {
    throw new Error(`Invalid numeric value for ${fieldName}.`);
  }
  return Math.max(0, Math.round(num * 100) / 100);
}

export async function getInventory(branchId?: string) {
  return prisma.inventory.findMany({
    where: branchId ? { branchId } : undefined,
    include: INVENTORY_INCLUDE,
    orderBy: [{ status: "desc" }, { itemName: "asc" }],
  });
}

export async function getInventoryItemById(id: string) {
  return prisma.inventory.findUnique({
    where: { id },
    include: INVENTORY_INCLUDE,
  });
}

export async function createInventoryItem(data: {
  branchId: string;
  itemName: string;
  sku?: string | null;
  category: string;
  quantity: number;
  unit: string;
  minThreshold: number;
  costPerUnit: number;
  supplier?: string | null;
  menuItemId?: string | null;
}) {
  const itemName = data.itemName.trim();
  const category = data.category.trim();
  const unit = data.unit.trim();
  if (!itemName) throw new Error("Item name is required.");
  if (!category) throw new Error("Category is required.");
  if (!unit) throw new Error("Unit is required.");

  const quantity = sanitizeFiniteNonNeg(data.quantity, "quantity");
  const minThreshold = sanitizeFiniteNonNeg(data.minThreshold, "minimum threshold");
  const costPerUnit = sanitizeFiniteNonNeg(data.costPerUnit, "cost per unit");

  return prisma.inventory.create({
    data: {
      branchId: data.branchId,
      itemName,
      sku: data.sku?.trim() || null,
      category,
      quantity,
      unit,
      minThreshold,
      costPerUnit,
      supplier: data.supplier?.trim() || null,
      menuItemId: data.menuItemId || null,
      status: computeStockStatus(quantity, minThreshold),
      lastRestocked: quantity > 0 ? new Date() : null,
    },
    include: INVENTORY_INCLUDE,
  });
}

export async function updateInventoryStock(
  id: string,
  updates:
    | number
    | {
        quantity?: number;
        delta?: number;
        itemName?: string;
        sku?: string | null;
        category?: string;
        unit?: string;
        minThreshold?: number;
        costPerUnit?: number;
        supplier?: string | null;
        menuItemId?: string | null;
      }
) {
  return runWriteTransaction(async (tx) => {
      const existing = await tx.inventory.findUnique({ where: { id } });
      if (!existing) throw new Error("Inventory item not found.");

      const data = typeof updates === "number" ? { quantity: updates } : updates;

      let nextQty = existing.quantity;
      if (data.delta !== undefined) {
        const deltaNum = Number(data.delta);
        if (!Number.isFinite(deltaNum)) {
          throw new Error("Invalid stock adjustment amount.");
        }
        nextQty = Math.max(0, Math.round((existing.quantity + deltaNum) * 100) / 100);
      } else if (data.quantity !== undefined) {
        nextQty = sanitizeFiniteNonNeg(data.quantity, "quantity");
      }

      const nextThreshold =
        data.minThreshold !== undefined
          ? sanitizeFiniteNonNeg(data.minThreshold, "minimum threshold")
          : existing.minThreshold;

      const nextCost =
        data.costPerUnit !== undefined
          ? sanitizeFiniteNonNeg(data.costPerUnit, "cost per unit")
          : undefined;

      const nextName =
        data.itemName !== undefined ? data.itemName.trim() : undefined;
      if (data.itemName !== undefined && !nextName) {
        throw new Error("Item name cannot be empty.");
      }

      if (nextName && nextName !== existing.itemName && existing.branchId) {
        const duplicate = await tx.inventory.findUnique({
          where: {
            branchId_itemName: {
              branchId: existing.branchId,
              itemName: nextName,
            },
          },
        });
        if (duplicate) {
          throw new Error(`"${nextName}" already exists in your canteen's inventory.`);
        }
      }

      return tx.inventory.update({
        where: { id },
        data: {
          ...(nextName ? { itemName: nextName } : {}),
          ...(data.sku !== undefined
            ? { sku: data.sku ? data.sku.trim() : null }
            : {}),
          ...(data.category !== undefined
            ? { category: data.category.trim() || existing.category }
            : {}),
          ...(data.unit !== undefined
            ? { unit: data.unit.trim() || existing.unit }
            : {}),
          ...(nextCost !== undefined ? { costPerUnit: nextCost } : {}),
          ...(data.supplier !== undefined
            ? { supplier: data.supplier ? data.supplier.trim() : null }
            : {}),
          ...(data.menuItemId !== undefined
            ? { menuItemId: data.menuItemId || null }
            : {}),
          minThreshold: nextThreshold,
          quantity: nextQty,
          status: computeStockStatus(nextQty, nextThreshold),
          lastRestocked:
            nextQty > existing.quantity ? new Date() : existing.lastRestocked,
        },
        include: INVENTORY_INCLUDE,
      });
  });
}

export async function deleteInventoryItem(id: string) {
  return prisma.inventory.delete({ where: { id } });
}
