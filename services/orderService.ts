import crypto from "crypto";
import { OrderStatus, OrderType, PaymentMethod } from "@prisma/client";
import { prisma } from "@/lib/db";
import { computeBranchStatus } from "@/lib/istTime";
import { getSystemSettings } from "@/services/settingsService";

export interface CreateOrderInput {
  branchId?: string;
  customerId?: string;
  tableId?: string;
  orderType?: OrderType;
  paymentMethod: PaymentMethod;
  gatewayOrderId?: string;
  upiApp?: string;
  upiId?: string;
  notes?: string;
  items: Array<{
    menuItemId: string;
    quantity: number;
    notes?: string;
  }>;
}

export interface InitiateUpiPaymentInput {
  branchId?: string;
  customerId: string;
  tableId?: string;
  orderType?: OrderType;
  upiApp?: string;
  upiId?: string;
  items: Array<{
    menuItemId: string;
    quantity: number;
    notes?: string;
  }>;
}

const UPI_ID_REGEX = /^[\w.-]{2,}@[a-zA-Z]{2,}$/;

const ORDER_DETAIL_INCLUDE = {
  branch: { select: { id: true, name: true, location: true } },
  table: { select: { id: true, tableNumber: true, label: true } },
  customer: {
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      studentOrStaffId: true,
    },
  },
  paymentTransaction: {
    select: {
      gatewayOrderId: true,
      transactionRef: true,
      method: true,
      upiApp: true,
      upiId: true,
      status: true,
    },
  },
  items: {
    include: {
      menuItem: {
        select: {
          id: true,
          name: true,
          category: true,
          isVeg: true,
          iconKey: true,
        },
      },
    },
  },
  reviews: {
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      targetType: true,
      targetKey: true,
      menuItemId: true,
      rating: true,
      comment: true,
      tags: true,
      createdAt: true,
      updatedAt: true,
    },
  },
} as const;

async function calculateAndValidateOrderDraft(input: {
  branchId?: string;
  tableId?: string;
  orderType?: OrderType;
  items: Array<{ menuItemId: string; quantity: number; notes?: string }>;
}) {
  if (!input.items || input.items.length === 0) {
    throw new Error("Order must contain at least one item.");
  }

  const sysSettings = await getSystemSettings();
  if (!sysSettings.orderingEnabled) {
    throw new Error(
      sysSettings.maintenanceMessage ||
        "Campus ordering is temporarily paused by administration."
    );
  }

  let gstPercent = sysSettings.defaultGstPercent ?? 5;
  let packagingFee = 0;
  let branchName = "CanteenX Campus";
  let branchSlug = "campus";
  const orderType = input.orderType ?? "TAKEAWAY";

  if (input.branchId) {
    const branch = await prisma.branch.findUnique({
      where: { id: input.branchId },
    });
    if (!branch) {
      throw new Error("Selected canteen branch not found.");
    }
    const istStatus = computeBranchStatus(branch);
    if (!istStatus.isOpen) {
      throw new Error(
        `${branch.name} is currently closed (${istStatus.openHours} IST).`
      );
    }
    if (orderType === "DINE_IN" && !branch.acceptDineIn) {
      throw new Error(`Dine-In ordering is disabled at ${branch.name}.`);
    }
    if (orderType === "TAKEAWAY" && !branch.acceptTakeaway) {
      throw new Error(`Counter Pickup is disabled at ${branch.name}.`);
    }
    gstPercent = Math.max(0, branch.gstPercent);
    packagingFee =
      orderType === "TAKEAWAY" ? Math.max(0, branch.packagingCharge) : 0;
    branchName = branch.name;
    branchSlug = branch.slug;
  }

  const menuIds = input.items.map((i) => i.menuItemId);
  const dbMenuItems = await prisma.menuItem.findMany({
    where: { id: { in: menuIds } },
  });
  const menuMap = new Map(dbMenuItems.map((m) => [m.id, m]));

  let subtotal = 0;
  const normalizedItems = input.items.map((item) => {
    const menu = menuMap.get(item.menuItemId);
    if (!menu || menu.isArchived) {
      throw new Error(`Menu item not found: ${item.menuItemId}`);
    }
    if (!menu.isAvailable) {
      throw new Error(`${menu.name} is currently unavailable.`);
    }
    if (input.branchId && menu.branchId && menu.branchId !== input.branchId) {
      throw new Error(`${menu.name} does not belong to the selected canteen.`);
    }
    const qty = Math.max(1, Math.floor(item.quantity));
    const totalPrice = menu.price * qty;
    subtotal += totalPrice;
    return {
      menuItemId: menu.id,
      quantity: qty,
      unitPrice: menu.price,
      totalPrice,
      notes: item.notes,
    };
  });

  const tax = Math.round((subtotal * gstPercent) / 100);
  const totalAmount = subtotal + tax + Math.round(packagingFee);

  const assignedTableId = orderType === "DINE_IN" ? input.tableId : undefined;
  if (assignedTableId) {
    const table = await prisma.table.findUnique({ where: { id: assignedTableId } });
    if (!table) {
      throw new Error("Selected table not found.");
    }
    if (input.branchId && table.branchId && table.branchId !== input.branchId) {
      throw new Error("Selected table does not belong to the chosen canteen.");
    }
    if (table.status !== "AVAILABLE") {
      throw new Error(
        `${table.label || `Table ${table.tableNumber}`} is no longer available. Please pick another table.`
      );
    }
  }

  return {
    orderType,
    branchName,
    branchSlug,
    subtotal,
    tax,
    packagingFee: Math.round(packagingFee),
    totalAmount,
    normalizedItems,
    assignedTableId,
  };
}

const APP_UPI_ACCOUNTS: Record<string, { pa: string; pn: string }> = {
  Navi: { pa: "9593489252@nyes", pn: "SUDIPTA BAG" },
  GPay: { pa: "sudiptabag256@oksbi", pn: "Sudipta Bag" },
  PhonePe: { pa: "9593489252@ybl", pn: "SUDIPTA BAG" },
  BHIM: { pa: "9593489252@upi", pn: "SUDIPTA BAG" },
};

function resolveUpiAccountForApp(
  upiApp: string,
  configuredVpa: string,
  configuredPayee: string
): { pa: string; pn: string } {
  const mapped = APP_UPI_ACCOUNTS[upiApp];
  if (mapped) return mapped;

  const isPlaceholder =
    !configuredVpa || configuredVpa === "canteenx.campus@okicici";
  return {
    pa: isPlaceholder ? "9593489252@upi" : configuredVpa,
    pn: isPlaceholder ? "SUDIPTA BAG" : configuredPayee || "SUDIPTA BAG",
  };
}

export async function initiateUpiPayment(input: InitiateUpiPaymentInput) {
  const [sysSettings, draft] = await Promise.all([
    getSystemSettings(),
    calculateAndValidateOrderDraft(input),
  ]);
  if (!sysSettings.allowUpiPayment) {
    throw new Error("UPI online payments are currently disabled by administration.");
  }
  const trimmedUpiId = input.upiId?.trim() || "";
  if (trimmedUpiId && !UPI_ID_REGEX.test(trimmedUpiId)) {
    throw new Error("Invalid UPI ID format (expected format: name@bank).");
  }

  const upiApp = input.upiApp?.trim() || "Navi";
  const gatewayOrderId = `PAY-${crypto.randomInt(100000, 999999)}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;
  const { pa: merchantVpa, pn: payeeName } = resolveUpiAccountForApp(
    upiApp,
    sysSettings.merchantUpiId,
    sysSettings.merchantPayeeName
  );
  const upiQuery = [
    `pa=${merchantVpa}`,
    `pn=${encodeURIComponent(payeeName)}`,
    `am=${draft.totalAmount.toFixed(2)}`,
    `cu=INR`,
    `tn=${encodeURIComponent(`Order at ${draft.branchName}`.slice(0, 50))}`,
  ].join("&");
  const upiUri = `upi://pay?${upiQuery}`;

  const txRow = await prisma.paymentTransaction.create({
    data: {
      gatewayOrderId,
      branchId: input.branchId || null,
      customerId: input.customerId,
      amount: draft.totalAmount,
      method: "UPI",
      upiApp,
      upiId: trimmedUpiId || null,
      upiUri,
      status: "INITIATED",
    },
  });

  return {
    gatewayOrderId: txRow.gatewayOrderId,
    amount: draft.totalAmount,
    subtotal: draft.subtotal,
    tax: draft.tax,
    packagingFee: draft.packagingFee,
    branchName: draft.branchName,
    merchantVpa,
    payeeName,
    upiApp,
    upiId: trimmedUpiId || null,
    upiUri,
    status: txRow.status,
  };
}

export async function cancelPaymentTransaction(
  gatewayOrderId: string,
  customerId: string
) {
  await prisma.paymentTransaction.updateMany({
    where: {
      gatewayOrderId,
      customerId,
      status: "INITIATED",
    },
    data: { status: "CANCELLED" },
  });
}

export async function getOrders(filters?: {
  customerId?: string;
  branchId?: string;
  status?: OrderStatus;
}) {
  return prisma.order.findMany({
    where: {
      ...(filters?.customerId ? { customerId: filters.customerId } : {}),
      ...(filters?.branchId ? { branchId: filters.branchId } : {}),
      ...(filters?.status ? { status: filters.status } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: ORDER_DETAIL_INCLUDE,
  });
}

export async function createOrder(input: CreateOrderInput) {
  const [sysSettings, draft] = await Promise.all([
    getSystemSettings(),
    calculateAndValidateOrderDraft(input),
  ]);

  if (input.paymentMethod === "UPI" && !sysSettings.allowUpiPayment) {
    throw new Error("UPI online payments are currently disabled by administration.");
  }
  if (input.paymentMethod === "CASH" && !sysSettings.allowCashPayment) {
    throw new Error("Cash at Counter payments are currently disabled by administration.");
  }

  const trimmedUpiId = input.upiId?.trim() || "";
  if (
    input.paymentMethod === "UPI" &&
    trimmedUpiId &&
    !UPI_ID_REGEX.test(trimmedUpiId)
  ) {
    throw new Error("Invalid UPI ID format (expected format: name@bank).");
  }

  const randomCode = crypto.randomInt(100000, 999999);
  const orderNumber = `ORD-${randomCode}`;
  const couponToken = `CX-${randomCode}-${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const paymentStatus = input.paymentMethod === "CASH" ? "UNPAID" : "PAID";
  const paymentNoteTag =
    input.paymentMethod === "UPI" && (input.upiApp || trimmedUpiId)
      ? `[UPI: ${[input.upiApp, trimmedUpiId].filter(Boolean).join(" / ")}]`
      : "";
  const combinedNotes = [input.notes?.trim(), paymentNoteTag]
    .filter(Boolean)
    .join(" ");

  return prisma.$transaction(async (tx) => {
    if (input.customerId) {
      await tx.customer.update({
        where: { id: input.customerId },
        data: {
          loyaltyPoints: {
            increment: Math.max(5, Math.floor(draft.totalAmount / 20)),
          },
        },
      });
    }

    if (draft.assignedTableId) {
      const occupied = await tx.table.updateMany({
        where: { id: draft.assignedTableId, status: "AVAILABLE" },
        data: { status: "OCCUPIED" },
      });
      if (occupied.count === 0) {
        throw new Error(
          "Selected table is no longer available. Please pick another table."
        );
      }
    }

    let verifiedGatewayRowId: string | null = null;
    let verifiedApp = input.upiApp?.trim() || "UPI";
    let verifiedUpiId = trimmedUpiId || null;

    if (input.paymentMethod === "UPI" && input.gatewayOrderId) {
      const gw = await tx.paymentTransaction.findUnique({
        where: { gatewayOrderId: input.gatewayOrderId },
      });
      if (!gw) {
        throw new Error("Payment session not found. Please retry payment.");
      }
      if (input.customerId && gw.customerId && gw.customerId !== input.customerId) {
        throw new Error("Payment session belongs to another user.");
      }
      if (gw.status !== "INITIATED" || gw.orderId) {
        throw new Error("This payment session has already been processed or expired.");
      }
      if (Math.abs(gw.amount - draft.totalAmount) > 0.5) {
        throw new Error(
          "Cart total changed during payment. Please re-initiate UPI payment."
        );
      }
      verifiedGatewayRowId = gw.id;
      verifiedApp = gw.upiApp || verifiedApp;
      verifiedUpiId = gw.upiId || verifiedUpiId;
    }

    const created = await tx.order.create({
      data: {
        orderNumber,
        couponToken,
        status: "PREPARING",
        orderType: draft.orderType,
        paymentStatus,
        paymentMethod: input.paymentMethod,
        subtotal: draft.subtotal,
        tax: draft.tax,
        discount: 0,
        totalAmount: draft.totalAmount,
        notes: combinedNotes || null,
        branchId: input.branchId || null,
        tableId: draft.assignedTableId || null,
        customerId: input.customerId || null,
        items: {
          create: draft.normalizedItems,
        },
      },
    });

    const txRef = `UTR${Date.now().toString().slice(-6)}${crypto.randomInt(
      100000,
      999999
    )}`;

    if (verifiedGatewayRowId) {
      await tx.paymentTransaction.update({
        where: { id: verifiedGatewayRowId },
        data: {
          orderId: created.id,
          transactionRef: txRef,
          status: "VERIFIED",
        },
      });
    } else {
      await tx.paymentTransaction.create({
        data: {
          gatewayOrderId: `PAY-${randomCode}-${crypto
            .randomBytes(2)
            .toString("hex")
            .toUpperCase()}`,
          transactionRef: input.paymentMethod === "UPI" ? txRef : null,
          orderId: created.id,
          branchId: input.branchId || null,
          customerId: input.customerId || null,
          amount: draft.totalAmount,
          method: input.paymentMethod,
          upiApp: input.paymentMethod === "UPI" ? verifiedApp : null,
          upiId: input.paymentMethod === "UPI" ? verifiedUpiId : null,
          status: input.paymentMethod === "CASH" ? "CASH_PENDING" : "VERIFIED",
        },
      });
    }

    return tx.order.findUniqueOrThrow({
      where: { id: created.id },
      include: ORDER_DETAIL_INCLUDE,
    });
  });
}

export async function getOrderById(orderId: string) {
  return prisma.order.findUnique({ where: { id: orderId } });
}

export async function updateOrderStatus(orderId: string, status: OrderStatus) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.order.update({
      where: { id: orderId },
      data: { status },
      include: ORDER_DETAIL_INCLUDE,
    });

    if (
      updated.tableId &&
      (status === "COMPLETED" || status === "CANCELLED")
    ) {
      await tx.table.update({
        where: { id: updated.tableId },
        data: { status: "AVAILABLE" },
      });
    }

    return updated;
  });
}
