export type InventoryStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";

export interface InventoryDTO {
  id: string;
  itemName: string;
  sku?: string | null;
  category: string;
  quantity: number;
  unit: string;
  minThreshold: number;
  costPerUnit: number;
  supplier?: string | null;
  status: InventoryStatus;
  branchId?: string | null;
  menuItemId?: string | null;
  menuItem?: {
    id: string;
    name: string;
  } | null;
  lastRestocked?: string | null;
  updatedAt?: string;
}
