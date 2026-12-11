export type UserRole = "ADMIN" | "MANAGER" | "CASHIER" | "KITCHEN" | "STAFF";

export type AccountType =
  | "STUDENT"
  | "FACULTY"
  | "ADMIN"
  | "CANTEEN_MANAGER"
  | "CAFETERIA_STAFF"
  | "UNIVERSITY"
  | "DEPARTMENT"
  | "ACCOUNTS";

export type SessionRole =
  | "CUSTOMER"
  | "ADMIN"
  | "CANTEEN_MANAGER"
  | "CAFETERIA_STAFF"
  | "UNIVERSITY"
  | "DEPARTMENT"
  | "ACCOUNTS";

export interface AuthCustomer {
  id: string;
  name: string;
  accountType: AccountType;
  email?: string | null;
  phone?: string | null;
  studentOrStaffId?: string | null;
  rollNumber?: string | null;
  department?: string | null;
  semester?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  loyaltyPoints: number;
  walletBalance: number;
}

export interface SessionUser {
  customerId: string;
  name: string;
  accountType?: AccountType;
  identifier: string;
  channel: "email" | "phone";
  role: SessionRole;
  branchId?: string | null;
  branchName?: string | null;
  walletBalance?: number;
  loyaltyPoints?: number;
  studentOrStaffId?: string | null;
  rollNumber?: string | null;
  department?: string | null;
  semester?: string | null;
}
