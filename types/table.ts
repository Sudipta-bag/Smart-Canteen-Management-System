export type TableStatus = "AVAILABLE" | "OCCUPIED" | "RESERVED" | "CLEANING";

export interface TableActiveOrderDTO {
  id: string;
  orderNumber: string;
  couponToken?: string | null;
  status: string;
  paymentStatus: string;
  totalAmount: number;
  customerName: string;
  createdAt: string;
}

export interface TableDTO {
  id: string;
  tableNumber: number;
  label?: string | null;
  capacity: number;
  status: TableStatus;
  location?: string | null;
  branchId?: string | null;
  activeOrder?: TableActiveOrderDTO | null;
}
