export interface BranchManagerInfo {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  studentOrStaffId?: string | null;
}

export interface BranchDTO {
  id: string;
  name: string;
  slug: string;
  location: string;
  description?: string | null;
  image?: string | null;
  contactPhone?: string | null;
  prepTimeLabel?: string;
  acceptDineIn?: boolean;
  acceptTakeaway?: boolean;
  allowUpiPayment?: boolean;
  allowCashPayment?: boolean;
  merchantUpiId?: string | null;
  merchantPayeeName?: string | null;
  gstPercent?: number;
  packagingCharge?: number;
  rating: number;
  isOpen: boolean;
  manualIsOpen?: boolean;
  isWithinSchedule?: boolean;
  autoClosedByTime?: boolean;
  istNowHHmm?: string;
  istNowFormatted?: string;
  themeColor: string;
  iconKey: string;
  openHours: string;
  openTime?: string;
  closeTime?: string;
  _count?: {
    menuItems: number;
    orders?: number;
    tables?: number;
    reviews?: number;
  };
  managers?: BranchManagerInfo[];
}

export interface MenuItemDTO {
  id: string;
  name: string;
  description?: string | null;
  category: string;
  price: number;
  image?: string | null;
  iconKey: string;
  isAvailable: boolean;
  isVeg: boolean;
  prepTimeMins: number;
  rating: number;
  branchId?: string | null;
  _count?: {
    reviews?: number;
  };
}

export interface CartItem {
  menuItem: MenuItemDTO;
  quantity: number;
}
