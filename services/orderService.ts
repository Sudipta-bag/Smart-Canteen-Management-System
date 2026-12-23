import crypto from "crypto";
import { OrderStatus, OrderType, PaymentMethod } from "@prisma/client";
import {
  generateCouponToken,
  generateGatewayOrderId,
  generateTxRef,
  generateUniqueOrderNumber,
  prisma,
  runWithDbRetry,
  runWriteTransaction,
} from "@/lib/db";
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

export const ORDER_DETAIL_INCLUDE = {
  branch: {
    select: {
      id: true,
      name: true,
      slug: true,
      location: true,
      prepTimeLabel: true,
      isOpen: true,
    },
  },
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
          image: true,
          price: true,
          isAvailable: true,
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

export async function calculateAndValidateOrderDraft(input: {
  branchId?: string;
  tableId?: string;
  orderType?: OrderType;
  skipHoursCheck?: boolean;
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
  let branchAllowUpiPayment = true;
  let branchAllowCashPayment = true;
  let branchMerchantUpiId: string | null = null;
  let branchMerchantPayeeName: string | null = null;
  const orderType = input.orderType ?? "TAKEAWAY";

  if (input.branchId) {
    const branch = await prisma.branch.findUnique({
      where: { id: input.branchId },
    });
    if (!branch) {
      throw new Error("Selected canteen branch not found.");
    }
    const istStatus = computeBranchStatus(branch);
    if (!input.skipHoursCheck && !istStatus.isOpen) {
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
    branchAllowUpiPayment = branch.allowUpiPayment;
    branchAllowCashPayment = branch.allowCashPayment;
    branchMerchantUpiId = branch.merchantUpiId ?? null;
    branchMerchantPayeeName = branch.merchantPayeeName ?? null;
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
    branchAllowUpiPayment,
    branchAllowCashPayment,
    branchMerchantUpiId,
    branchMerchantPayeeName,
    subtotal,
    tax,
    packagingFee: Math.round(packagingFee),
    totalAmount,
    normalizedItems,
    assignedTableId,
  };
}

function resolveUpiAccountForApp(
  configuredVpa: string,
  configuredPayee: string,
  branchVpa?: string | null,
  branchPayee?: string | null,
  branchName?: string
): { pa: string; pn: string; isConfiguredMerchant: boolean } {
  if (branchVpa && branchVpa.trim()) {
    return {
      pa: branchVpa.trim(),
      pn: branchPayee?.trim() || branchName || configuredPayee || "CanteenX",
      isConfiguredMerchant: true,
    };
  }

  const trimmedSysVpa = (configuredVpa || "").trim();
  const isPlaceholder =
    !trimmedSysVpa || trimmedSysVpa === "canteenx.campus@okicici";

  return {
    pa: trimmedSysVpa || "canteenx.campus@okicici",
    pn: configuredPayee?.trim() || branchName || "CanteenX",
    isConfiguredMerchant: !isPlaceholder,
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
  if (!draft.branchAllowUpiPayment) {
    throw new Error(`UPI online payments are disabled at ${draft.branchName}.`);
  }
  const trimmedUpiId = input.upiId?.trim() || "";
  if (trimmedUpiId && !UPI_ID_REGEX.test(trimmedUpiId)) {
    throw new Error("Invalid UPI ID format (expected format: name@bank).");
  }

  const upiApp = input.upiApp?.trim() || "UPI";
  const gatewayOrderId = generateGatewayOrderId("PAY");
  const {
    pa: merchantVpa,
    pn: payeeName,
    isConfiguredMerchant,
  } = resolveUpiAccountForApp(
    sysSettings.merchantUpiId,
    sysSettings.merchantPayeeName,
    draft.branchMerchantUpiId,
    draft.branchMerchantPayeeName,
    draft.branchName
  );
  const upiQuery = [
    `pa=${encodeURIComponent(merchantVpa)}`,
    `pn=${encodeURIComponent(payeeName)}`,
    `mc=5814`,
    `mode=02`,
    `tr=${encodeURIComponent(gatewayOrderId)}`,
    `am=${draft.totalAmount.toFixed(2)}`,
    `cu=INR`,
    `tn=${encodeURIComponent(`Order at ${draft.branchName}`.slice(0, 50))}`,
  ].join("&");
  const upiUri = `upi://pay?${upiQuery}`;

  let razorpayConfig: {
    keyId: string;
    orderId: string;
    amountPaise: number;
  } | null = null;

  const rzpKeyId = process.env.RAZORPAY_KEY_ID?.trim();
  const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (rzpKeyId && rzpKeySecret) {
    const amountPaise = Math.round(draft.totalAmount * 100);
    const authHeader = Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString("base64");
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: gatewayOrderId,
        notes: {
          gatewayOrderId,
          customerId: input.customerId,
          branchId: input.branchId || "campus",
          upiApp,
        },
      }),
    });
    if (rzpRes.ok) {
      const rzpOrder = await rzpRes.json();
      if (rzpOrder?.id) {
        razorpayConfig = {
          keyId: rzpKeyId,
          orderId: String(rzpOrder.id),
          amountPaise,
        };
      }
    } else {
      const errText = await rzpRes.text().catch(() => "");
      throw new Error(
        `Payment gateway order creation failed (${rzpRes.status}): ${errText || "Check Razorpay credentials."}`
      );
    }
  }

  const txRow = await runWithDbRetry(() =>
    prisma.paymentTransaction.create({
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
    })
  );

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
    mode: trimmedUpiId ? ("COLLECT" as const) : ("INTENT_QR" as const),
    expiresAt: new Date(txRow.createdAt.getTime() + 5 * 60 * 1000).toISOString(),
    razorpay: razorpayConfig,
    paymentFlowMode: razorpayConfig ? ("GATEWAY" as const) : ("DIRECT_UPI" as const),
    isConfiguredMerchant: Boolean(razorpayConfig) || isConfiguredMerchant,
    status: txRow.status,
  };
}

export async function authorizePaymentTransaction(input: {
  gatewayOrderId: string;
  transactionRef?: string;
  upiApp?: string;
  upiId?: string;
}) {
  return runWriteTransaction(async (tx) => {
      const existing = await tx.paymentTransaction.findUnique({
        where: { gatewayOrderId: input.gatewayOrderId },
      });
      if (!existing) {
        throw new Error("Payment transaction not found.");
      }
      if (existing.status === "VERIFIED" || existing.status === "AUTHORIZED") {
        return existing;
      }
      if (existing.status === "CANCELLED" || existing.status === "FAILED") {
        throw new Error(`Payment transaction is ${existing.status}.`);
      }

      await tx.paymentTransaction.updateMany({
        where: {
          gatewayOrderId: input.gatewayOrderId,
          status: { in: ["INITIATED", "PENDING_VERIFICATION"] },
        },
        data: {
          status: "AUTHORIZED",
          ...(input.transactionRef ? { transactionRef: input.transactionRef } : {}),
          ...(input.upiApp ? { upiApp: input.upiApp } : {}),
          ...(input.upiId ? { upiId: input.upiId } : {}),
        },
      });

      return tx.paymentTransaction.findUniqueOrThrow({
        where: { gatewayOrderId: input.gatewayOrderId },
      });
  });
}

const UTR_12_DIGIT_REGEX = /^\d{12}$/;

export async function submitUpiUtrReference(input: {
  gatewayOrderId: string;
  utr: string;
  customerId: string;
}) {
  const cleanUtr = input.utr.trim();
  if (!UTR_12_DIGIT_REGEX.test(cleanUtr)) {
    throw new Error(
      "Enter a valid 12-digit numeric UPI Reference / UTR number from your payment receipt."
    );
  }

  return runWriteTransaction(async (tx) => {
    const existing = await tx.paymentTransaction.findFirst({
      where: {
        gatewayOrderId: input.gatewayOrderId,
        customerId: input.customerId,
      },
    });
    if (!existing) {
      throw new Error("Payment session not found.");
    }
    if (existing.orderId) {
      throw new Error("This payment session has already been used for an order.");
    }
    if (existing.status === "CANCELLED" || existing.status === "FAILED") {
      throw new Error(`Payment session is ${existing.status.toLowerCase()}. Please start a new payment.`);
    }
    if (Date.now() - existing.createdAt.getTime() > 15 * 60 * 1000) {
      throw new Error("Payment session expired. Please initiate payment again.");
    }
    if (existing.status === "AUTHORIZED" || existing.status === "VERIFIED") {
      return existing;
    }

    const duplicateUtr = await tx.paymentTransaction.findFirst({
      where: {
        transactionRef: cleanUtr,
        id: { not: existing.id },
      },
      select: { id: true },
    });
    if (duplicateUtr) {
      throw new Error(
        "This 12-digit UTR / Transaction ID has already been submitted on another order."
      );
    }

    await tx.paymentTransaction.update({
      where: { id: existing.id },
      data: {
        transactionRef: cleanUtr,
        status: "PENDING_VERIFICATION",
      },
    });

    return tx.paymentTransaction.findUniqueOrThrow({
      where: { id: existing.id },
    });
  });
}

export async function verifyRazorpayPaymentSignature(input: {
  gatewayOrderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  customerId: string;
}) {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) {
    throw new Error("Razorpay credentials are not configured on the server.");
  }

  const tx = await prisma.paymentTransaction.findFirst({
    where: {
      gatewayOrderId: input.gatewayOrderId,
      customerId: input.customerId,
    },
  });
  if (!tx) {
    throw new Error("Payment session not found.");
  }

  const expected = crypto
    .createHmac("sha256", keySecret)
    .update(`${input.razorpayOrderId}|${input.razorpayPaymentId}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(input.razorpaySignature.trim(), "utf8");
  if (
    expectedBuf.length !== actualBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, actualBuf)
  ) {
    throw new Error("Invalid Razorpay payment signature.");
  }

  // Server-to-server verification with Razorpay Payments API to confirm captured/authorized amount
  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const rzpPaymentRes = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(input.razorpayPaymentId)}`,
    {
      method: "GET",
      headers: { Authorization: `Basic ${authHeader}` },
      cache: "no-store",
    }
  );
  if (!rzpPaymentRes.ok) {
    throw new Error("Unable to confirm payment status with Razorpay server.");
  }
  const rzpPayment = (await rzpPaymentRes.json()) as {
    status?: string;
    order_id?: string;
    amount?: number;
    currency?: string;
    acquirer_data?: { upi_transaction_id?: string; rrn?: string };
  };

  if (
    rzpPayment.order_id !== input.razorpayOrderId ||
    (rzpPayment.status !== "captured" && rzpPayment.status !== "authorized")
  ) {
    throw new Error("Razorpay payment is not captured or authorized.");
  }
  const expectedPaise = Math.round(tx.amount * 100);
  if (
    typeof rzpPayment.amount !== "number" ||
    Math.abs(rzpPayment.amount - expectedPaise) > 100 ||
    (rzpPayment.currency && rzpPayment.currency !== "INR")
  ) {
    throw new Error("Paid amount does not match the order total.");
  }

  const bankUtr =
    rzpPayment.acquirer_data?.upi_transaction_id ||
    rzpPayment.acquirer_data?.rrn ||
    input.razorpayPaymentId;

  return authorizePaymentTransaction({
    gatewayOrderId: input.gatewayOrderId,
    transactionRef: String(bankUtr),
  });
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

export type OrderStatusGroup = "ALL" | "ACTIVE" | "COMPLETED" | "CANCELLED";

function buildOrderWhereClause(filters?: {
  customerId?: string;
  branchId?: string;
  status?: OrderStatus;
  statusGroup?: OrderStatusGroup;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}) {
  const statusFilter: Record<string, unknown> | undefined = filters?.status
    ? { status: filters.status }
    : filters?.statusGroup === "ACTIVE"
    ? { status: { in: ["PENDING", "PREPARING", "READY", "SERVED"] as OrderStatus[] } }
    : filters?.statusGroup === "COMPLETED"
    ? { status: "COMPLETED" as OrderStatus }
    : filters?.statusGroup === "CANCELLED"
    ? { status: "CANCELLED" as OrderStatus }
    : undefined;

  const createdAtFilter: { gte?: Date; lte?: Date } = {};
  if (filters?.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateFrom)) {
    createdAtFilter.gte = new Date(`${filters.dateFrom}T00:00:00+05:30`);
  }
  if (filters?.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)) {
    createdAtFilter.lte = new Date(`${filters.dateTo}T23:59:59.999+05:30`);
  }

  return {
    ...(filters?.customerId ? { customerId: filters.customerId } : {}),
    ...(filters?.branchId ? { branchId: filters.branchId } : {}),
    ...(statusFilter ?? {}),
    ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
  };
}

export async function getOrders(filters?: {
  customerId?: string;
  branchId?: string;
  status?: OrderStatus;
  statusGroup?: OrderStatusGroup;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
}) {
  const q = filters?.search?.trim().toLowerCase() || "";
  const limit = Math.min(Math.max(filters?.limit ?? 250, 1), 1000);
  const rows = await prisma.order.findMany({
    where: buildOrderWhereClause(filters),
    orderBy: { createdAt: "desc" },
    take: q ? Math.max(limit, 500) : limit,
    include: ORDER_DETAIL_INCLUDE,
  });

  if (!q) return rows;

  return rows
    .filter((order) => {
      if (order.orderNumber.toLowerCase().includes(q)) return true;
      if ((order.couponToken || "").toLowerCase().includes(q)) return true;
      if ((order.branch?.name || "").toLowerCase().includes(q)) return true;
      if ((order.customer?.name || "").toLowerCase().includes(q)) return true;
      return order.items.some((it) =>
        (it.menuItem?.name || "").toLowerCase().includes(q)
      );
    })
    .slice(0, limit);
}

export async function getOrderSummary(filters?: {
  customerId?: string;
  branchId?: string;
}) {
  const baseWhere = {
    ...(filters?.customerId ? { customerId: filters.customerId } : {}),
    ...(filters?.branchId ? { branchId: filters.branchId } : {}),
  };
  const rows = await prisma.order.findMany({
    where: baseWhere,
    select: { status: true, totalAmount: true },
  });
  let active = 0;
  let completed = 0;
  let cancelled = 0;
  let totalSpent = 0;
  for (const row of rows) {
    if (row.status === "CANCELLED") {
      cancelled += 1;
    } else if (row.status === "COMPLETED") {
      completed += 1;
      totalSpent += row.totalAmount;
    } else {
      active += 1;
      totalSpent += row.totalAmount;
    }
  }
  return {
    total: rows.length,
    active,
    completed,
    cancelled,
    totalSpent: Math.round(totalSpent),
  };
}

export async function getOrderDetails(idOrOrderNumber: string) {
  return prisma.order.findFirst({
    where: {
      OR: [{ id: idOrOrderNumber }, { orderNumber: idOrOrderNumber }],
    },
    include: ORDER_DETAIL_INCLUDE,
  });
}

export async function createOrder(input: CreateOrderInput) {
  const [sysSettings, draft] = await Promise.all([
    getSystemSettings(),
    calculateAndValidateOrderDraft(input),
  ]);

  if (input.paymentMethod === "UPI" && (!sysSettings.allowUpiPayment || !draft.branchAllowUpiPayment)) {
    throw new Error(
      !sysSettings.allowUpiPayment
        ? "UPI online payments are currently disabled by administration."
        : `UPI online payments are disabled at ${draft.branchName}.`
    );
  }
  if (input.paymentMethod === "CASH" && (!sysSettings.allowCashPayment || !draft.branchAllowCashPayment)) {
    throw new Error(
      !sysSettings.allowCashPayment
        ? "Cash at Counter payments are currently disabled by administration."
        : `Cash at Counter payments are disabled at ${draft.branchName}.`
    );
  }

  if (input.paymentMethod === "UPI" && !input.gatewayOrderId?.trim()) {
    throw new Error(
      "UPI payment session is required. Please complete UPI payment before placing the order."
    );
  }

  const trimmedUpiId = input.upiId?.trim() || "";
  if (
    input.paymentMethod === "UPI" &&
    trimmedUpiId &&
    !UPI_ID_REGEX.test(trimmedUpiId)
  ) {
    throw new Error("Invalid UPI ID format (expected format: name@bank).");
  }

  const specificApp =
    input.upiApp && input.upiApp.trim().toUpperCase() !== "UPI"
      ? input.upiApp.trim()
      : "";
  const paymentNoteTag =
    input.paymentMethod === "UPI" && (specificApp || trimmedUpiId)
      ? `[UPI: ${[specificApp, trimmedUpiId].filter(Boolean).join(" / ")}]`
      : "";

  return runWriteTransaction(async (tx) => {
    const orderNumber = generateUniqueOrderNumber();
    const couponToken = generateCouponToken(draft.branchSlug);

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
      let existingGatewayRef: string | null = null;
      let orderPaymentStatus: "PAID" | "UNPAID" =
        input.paymentMethod === "CASH" ? "UNPAID" : "UNPAID";
      let nextGatewayStatus = "VERIFIED";
      let utrVerifyNote = "";

      if (input.paymentMethod === "UPI") {
        const gw = await tx.paymentTransaction.findUnique({
          where: { gatewayOrderId: input.gatewayOrderId! },
        });
        if (!gw) {
          throw new Error("Payment session not found. Please retry payment.");
        }
        if (input.customerId && gw.customerId && gw.customerId !== input.customerId) {
          throw new Error("Payment session belongs to another user.");
        }
        if (gw.orderId) {
          throw new Error("This payment session has already been used for an order.");
        }
        if (Date.now() - gw.createdAt.getTime() > 15 * 60 * 1000) {
          throw new Error("Payment session expired. Please initiate payment again.");
        }
        if (Math.abs(gw.amount - draft.totalAmount) > 0.5) {
          throw new Error(
            "Cart total changed during payment. Please re-initiate UPI payment."
          );
        }

        if (gw.status === "AUTHORIZED") {
          orderPaymentStatus = "PAID";
          nextGatewayStatus = "VERIFIED";
        } else if (gw.status === "PENDING_VERIFICATION" && gw.transactionRef) {
          orderPaymentStatus = "UNPAID";
          nextGatewayStatus = "PENDING_VERIFICATION";
          utrVerifyNote = `[UTR Submitted: ${gw.transactionRef} • Verify at Counter]`;
        } else {
          throw new Error(
            "UPI payment is not confirmed yet. Complete payment in your UPI app or submit your 12-digit UTR."
          );
        }

        verifiedGatewayRowId = gw.id;
        verifiedApp = gw.upiApp || verifiedApp;
        verifiedUpiId = gw.upiId || verifiedUpiId;
        existingGatewayRef = gw.transactionRef || null;
      }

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

      const combinedNotes = [input.notes?.trim(), paymentNoteTag, utrVerifyNote]
        .filter(Boolean)
        .join(" ");

      const created = await tx.order.create({
        data: {
          orderNumber,
          couponToken,
          status: "PREPARING",
          orderType: draft.orderType,
          paymentStatus: orderPaymentStatus,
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

      if (verifiedGatewayRowId) {
        const linked = await tx.paymentTransaction.updateMany({
          where: { id: verifiedGatewayRowId, orderId: null },
          data: {
            orderId: created.id,
            ...(existingGatewayRef ? { transactionRef: existingGatewayRef } : {}),
            status: nextGatewayStatus,
          },
        });
        if (linked.count === 0) {
          throw new Error("This payment session has already been processed.");
        }
      } else {
        await tx.paymentTransaction.create({
          data: {
            gatewayOrderId: generateGatewayOrderId("PAY"),
            transactionRef: null,
            orderId: created.id,
            branchId: input.branchId || null,
            customerId: input.customerId || null,
            amount: draft.totalAmount,
            method: input.paymentMethod,
            upiApp: null,
            upiId: null,
            status: "CASH_PENDING",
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
  return runWriteTransaction(async (tx) => {
      const existing = await tx.order.findUnique({
        where: { id: orderId },
        select: { id: true, status: true, paymentStatus: true, tableId: true },
      });
      if (!existing) {
        throw new Error("Order not found.");
      }
      if (status === "COMPLETED" && existing.paymentStatus === "UNPAID") {
        throw new Error(
          "Collect payment at counter before marking this order COMPLETED."
        );
      }

      const nextPaymentStatus =
        status === "CANCELLED" && existing.paymentStatus === "PAID"
          ? "REFUNDED"
          : existing.paymentStatus;

      const updated = await tx.order.update({
        where: { id: orderId },
        data: {
          status,
          ...(nextPaymentStatus !== existing.paymentStatus
            ? { paymentStatus: nextPaymentStatus }
            : {}),
        },
        include: ORDER_DETAIL_INCLUDE,
      });

      if (status === "CANCELLED" && existing.paymentStatus === "PAID") {
        await tx.paymentTransaction.updateMany({
          where: { orderId },
          data: { status: "REFUNDED" },
        });
      }

      if (
        updated.tableId &&
        (status === "COMPLETED" || status === "CANCELLED")
      ) {
        const otherActive = await tx.order.count({
          where: {
            tableId: updated.tableId,
            id: { not: orderId },
            status: { in: ["PENDING", "PREPARING", "READY", "SERVED"] },
          },
        });
        if (otherActive === 0) {
          await tx.table.update({
            where: { id: updated.tableId },
            data: { status: "AVAILABLE" },
          });
        }
      }

      return updated;
  });
}

export async function cancelCustomerOrder(
  idOrOrderNumber: string,
  customerId: string,
  reason?: string
) {
  return runWriteTransaction(async (tx) => {
    const existing = await tx.order.findFirst({
      where: {
        OR: [{ id: idOrOrderNumber }, { orderNumber: idOrOrderNumber }],
      },
      select: {
        id: true,
        customerId: true,
        status: true,
        paymentStatus: true,
        tableId: true,
        notes: true,
      },
    });

    if (!existing) {
      throw new Error("Order not found.");
    }
    if (existing.customerId !== customerId) {
      throw new Error("You can only cancel your own orders.");
    }
    if (existing.status === "CANCELLED") {
      throw new Error("This order is already cancelled.");
    }
    if (
      existing.status === "READY" ||
      existing.status === "SERVED" ||
      existing.status === "COMPLETED"
    ) {
      throw new Error(
        `Order cannot be cancelled once it is ${existing.status.toLowerCase()}.`
      );
    }

    const nextPaymentStatus =
      existing.paymentStatus === "PAID" ? "REFUNDED" : existing.paymentStatus;
    const cancelNote = reason?.trim()
      ? `[Cancelled by customer: ${reason.trim()}]`
      : "[Cancelled by customer]";
    const nextNotes = [existing.notes?.trim(), cancelNote]
      .filter(Boolean)
      .join(" ");

    const updated = await tx.order.update({
      where: { id: existing.id },
      data: {
        status: "CANCELLED",
        notes: nextNotes,
        ...(nextPaymentStatus !== existing.paymentStatus
          ? { paymentStatus: nextPaymentStatus }
          : {}),
      },
      include: ORDER_DETAIL_INCLUDE,
    });

    if (existing.paymentStatus === "PAID") {
      await tx.paymentTransaction.updateMany({
        where: { orderId: existing.id },
        data: { status: "REFUNDED" },
      });
    }

    if (updated.tableId) {
      const otherActive = await tx.order.count({
        where: {
          tableId: updated.tableId,
          id: { not: existing.id },
          status: { in: ["PENDING", "PREPARING", "READY", "SERVED"] },
        },
      });
      if (otherActive === 0) {
        await tx.table.update({
          where: { id: updated.tableId },
          data: { status: "AVAILABLE" },
        });
      }
    }

    return updated;
  });
}

export async function prepareReorderFromOrder(
  idOrOrderNumber: string,
  customerId: string,
  allowAnyOwner = false
) {
  const order = await prisma.order.findFirst({
    where: {
      OR: [{ id: idOrOrderNumber }, { orderNumber: idOrOrderNumber }],
    },
    include: {
      branch: true,
      items: {
        include: {
          menuItem: true,
        },
      },
    },
  });

  if (!order) {
    throw new Error("Order not found.");
  }
  if (!allowAnyOwner && order.customerId !== customerId) {
    throw new Error("You can only reorder from your own order history.");
  }
  if (!order.branch) {
    throw new Error("The canteen branch for this order is no longer available.");
  }

  const branchStatus = computeBranchStatus(order.branch);
  if (!branchStatus.isOpen) {
    throw new Error(
      `${order.branch.name} is currently closed (${branchStatus.openHours} IST).`
    );
  }

  const menuIds = order.items.map((it) => it.menuItemId);
  const liveMenus = await prisma.menuItem.findMany({
    where: { id: { in: menuIds } },
  });
  const liveMap = new Map(liveMenus.map((m) => [m.id, m]));

  const availableItems: Array<{
    menuItem: {
      id: string;
      name: string;
      description: string | null;
      category: string;
      price: number;
      image: string | null;
      iconKey: string;
      isAvailable: boolean;
      isVeg: boolean;
      prepTimeMins: number;
      rating: number;
      branchId: string | null;
    };
    quantity: number;
    previousUnitPrice: number;
  }> = [];
  const unavailableItems: string[] = [];
  const priceChanges: Array<{ name: string; oldPrice: number; newPrice: number }> = [];

  for (const item of order.items) {
    const live = liveMap.get(item.menuItemId);
    if (!live || live.isArchived || !live.isAvailable) {
      unavailableItems.push(item.menuItem?.name || "Unavailable dish");
      continue;
    }
    if (live.price !== item.unitPrice) {
      priceChanges.push({
        name: live.name,
        oldPrice: item.unitPrice,
        newPrice: live.price,
      });
    }
    availableItems.push({
      menuItem: {
        id: live.id,
        name: live.name,
        description: live.description,
        category: live.category,
        price: live.price,
        image: live.image,
        iconKey: live.iconKey,
        isAvailable: live.isAvailable,
        isVeg: live.isVeg,
        prepTimeMins: live.prepTimeMins,
        rating: live.rating,
        branchId: live.branchId,
      },
      quantity: Math.max(1, item.quantity),
      previousUnitPrice: item.unitPrice,
    });
  }

  if (availableItems.length === 0) {
    throw new Error(
      `None of the items from ${order.orderNumber} are currently available at ${order.branch.name}.`
    );
  }

  return {
    branch: {
      ...order.branch,
      isOpen: branchStatus.isOpen,
      openHours: branchStatus.openHours,
      manualIsOpen: branchStatus.manualIsOpen,
      isWithinSchedule: branchStatus.isWithinSchedule,
      autoClosedByTime: branchStatus.autoClosedByTime,
      istNowHHmm: branchStatus.istNowHHmm,
      istNowFormatted: branchStatus.istNowFormatted,
    },
    items: availableItems,
    unavailableItems,
    priceChanges,
  };
}
