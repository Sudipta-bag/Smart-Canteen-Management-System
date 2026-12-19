import { OrderType, PaymentMethod } from "@prisma/client";
import {
  generateCouponToken,
  generateGatewayOrderId,
  generateTxRef,
  generateUniqueOrderNumber,
  prisma,
  runWriteTransaction,
} from "@/lib/db";
import {
  calculateAndValidateOrderDraft,
  ORDER_DETAIL_INCLUDE,
} from "@/services/orderService";

export async function getBillingOverview(branchId?: string, limit = 250) {
  const where = branchId ? { branchId } : undefined;
  const safeLimit = Math.min(Math.max(limit, 1), 1000);

  const [orders, paidByMethod, statusAgg] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: safeLimit,
      include: ORDER_DETAIL_INCLUDE,
    }),
    prisma.order.groupBy({
      by: ["paymentMethod"],
      where: {
        ...(branchId ? { branchId } : {}),
        paymentStatus: "PAID",
      },
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["paymentStatus", "status"],
      where,
      _sum: { totalAmount: true },
      _count: { _all: true },
    }),
  ]);

  let paidRevenue = 0;
  let pendingAmount = 0;
  let refundedAmount = 0;
  let paidCount = 0;
  let unpaidCount = 0;
  let refundedCount = 0;
  let totalInvoices = 0;

  for (const row of statusAgg) {
    const sum = row._sum.totalAmount ?? 0;
    const cnt = row._count._all;
    totalInvoices += cnt;
    if (row.paymentStatus === "PAID") {
      paidRevenue += sum;
      paidCount += cnt;
    } else if (row.paymentStatus === "REFUNDED") {
      refundedAmount += sum;
      refundedCount += cnt;
    } else if (row.paymentStatus === "UNPAID" && row.status !== "CANCELLED") {
      pendingAmount += sum;
      unpaidCount += cnt;
    }
  }

  let upiRevenue = 0;
  let cashRevenue = 0;
  let cardRevenue = 0;
  for (const row of paidByMethod) {
    const sum = row._sum.totalAmount ?? 0;
    if (row.paymentMethod === "UPI") upiRevenue += sum;
    else if (row.paymentMethod === "CARD") cardRevenue += sum;
    else cashRevenue += sum;
  }

  return {
    paidRevenue,
    pendingAmount,
    refundedAmount,
    upiRevenue,
    cashRevenue,
    cardRevenue,
    paidCount,
    unpaidCount,
    refundedCount,
    totalInvoices,
    orders,
  };
}

export async function settleOrderPayment(
  orderId: string,
  paymentMethod: PaymentMethod
) {
  return runWriteTransaction(async (tx) => {
    const txRef = generateTxRef("STL");

      const existing = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          status: true,
          paymentStatus: true,
          branchId: true,
          customerId: true,
          totalAmount: true,
        },
      });
      if (!existing) {
        throw new Error("Order not found.");
      }
      if (existing.status === "CANCELLED") {
        throw new Error("Cannot settle payment for a cancelled order.");
      }
      if (existing.paymentStatus !== "UNPAID") {
        throw new Error("Only unpaid invoices can be settled.");
      }

      const settledGuard = await tx.order.updateMany({
        where: { id: orderId, paymentStatus: "UNPAID" },
        data: {
          paymentStatus: "PAID",
          paymentMethod,
        },
      });
      if (settledGuard.count === 0) {
        throw new Error("Invoice was already settled concurrently.");
      }

      const updated = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        include: ORDER_DETAIL_INCLUDE,
      });

      const existingTx = await tx.paymentTransaction.findUnique({
        where: { orderId },
        select: { id: true, transactionRef: true },
      });

      if (existingTx) {
        await tx.paymentTransaction.update({
          where: { id: existingTx.id },
          data: {
            method: paymentMethod,
            transactionRef: existingTx.transactionRef || txRef,
            status: "SETTLED",
          },
        });
      } else {
        await tx.paymentTransaction.create({
          data: {
            gatewayOrderId: generateGatewayOrderId("POS"),
            transactionRef: txRef,
            orderId,
            branchId: existing.branchId,
            customerId: existing.customerId,
            amount: existing.totalAmount,
            method: paymentMethod,
            status: "SETTLED",
          },
        });
      }

      return updated;
  });
}

export async function createPosOrder(input: {
  branchId: string;
  tableId?: string;
  orderType?: OrderType;
  paymentMethod: PaymentMethod;
  collectNow: boolean;
  customerName?: string;
  notes?: string;
  items: Array<{ menuItemId: string; quantity: number; notes?: string }>;
}) {
  const draft = await calculateAndValidateOrderDraft({
    branchId: input.branchId,
    tableId: input.tableId,
    orderType: input.orderType ?? "TAKEAWAY",
    skipHoursCheck: true,
    items: input.items,
  });

  const paymentStatus = input.collectNow ? "PAID" : "UNPAID";
  const walkInLabel = input.customerName?.trim();
  const combinedNotes = [
    walkInLabel ? `POS Guest: ${walkInLabel}` : "Counter POS Sale",
    input.notes?.trim() || null,
  ]
    .filter(Boolean)
    .join(" | ");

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
          notes: combinedNotes,
          branchId: input.branchId,
          tableId: draft.assignedTableId || null,
          items: {
            create: draft.normalizedItems,
          },
        },
      });

      const txRef = generateTxRef("POS");

      await tx.paymentTransaction.create({
        data: {
          gatewayOrderId: generateGatewayOrderId("POS"),
          transactionRef: input.collectNow ? txRef : null,
          orderId: created.id,
          branchId: input.branchId,
          amount: draft.totalAmount,
          method: input.paymentMethod,
          status: input.collectNow ? "SETTLED" : "CASH_PENDING",
        },
      });

      return tx.order.findUniqueOrThrow({
        where: { id: created.id },
        include: ORDER_DETAIL_INCLUDE,
      });
  });
}
