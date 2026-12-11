export type TableStatus = "AVAILABLE" | "OCCUPIED" | "RESERVED" | "CLEANING";

export interface TableDTO {
  id: string;
  tableNumber: number;
  label?: string | null;
  capacity: number;
  status: TableStatus;
  location?: string | null;
  branchId?: string | null;
}
