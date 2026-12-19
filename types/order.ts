export type OrderStatus =
  | "PENDING"
  | "PREPARING"
  | "READY"
  | "SERVED"
  | "COMPLETED"
  | "CANCELLED";

export type OrderType = "DINE_IN" | "TAKEAWAY";
export type PaymentStatus = "UNPAID" | "PAID" | "REFUNDED";
export type PaymentMethod = "CASH" | "CARD" | "UPI" | "NET_BANKING" | "WALLET";

export interface OrderItemDTO {
  id: string;
  menuItemId: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  notes?: string | null;
  menuItem?: {
    id: string;
    name: string;
    category: string;
    isVeg: boolean;
    iconKey?: string;
    image?: string | null;
    price?: number;
    isAvailable?: boolean;
  };
}

export interface OrderReviewDTO {
  id: string;
  targetType: "BRANCH" | "MENU_ITEM" | string;
  targetKey: string;
  menuItemId?: string | null;
  rating: number;
  comment?: string | null;
  tags?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderDTO {
  id: string;
  orderNumber: string;
  couponToken?: string | null;
  status: OrderStatus;
  orderType: OrderType;
  paymentStatus: PaymentStatus;
  paymentMethod?: PaymentMethod | null;
  subtotal: number;
  tax: number;
  discount: number;
  totalAmount: number;
  notes?: string | null;
  createdAt: string;
  updatedAt?: string;
  paymentTransaction?: {
    gatewayOrderId: string;
    transactionRef?: string | null;
    method: string;
    upiApp?: string | null;
    upiId?: string | null;
    status: string;
  } | null;
  branch?: {
    id: string;
    name: string;
    slug?: string;
    location: string;
    prepTimeLabel?: string;
    isOpen?: boolean;
  } | null;
  table?: {
    id: string;
    tableNumber: number;
    label?: string | null;
  } | null;
  customer?: {
    id: string;
    name: string;
    phone?: string | null;
    email?: string | null;
    studentOrStaffId?: string | null;
  } | null;
  items: OrderItemDTO[];
  reviews?: OrderReviewDTO[];
}

export interface OrderSummaryDTO {
  total: number;
  active: number;
  completed: number;
  cancelled: number;
  totalSpent: number;
}
