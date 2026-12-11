import crypto from "crypto";
import { PaymentMethod } from "@prisma/client";
import { prisma } from "@/lib/db";

export async function getBillingOverview(branchId?: string) {
  const orders = await prisma.order.findMany({
    where: branchId ? { branchId } : undefined,
    orderBy: { createdAt: "desc" },
    include: {
      branch: { select: { name: true } },
      customer: { select: { name: true, studentOrStaffId: true } },
      paymentTransaction: {
        select: {
          gatewayOrderId: true,
          transactionRef: true,
          method: true,
          upiApp: true,
          status: true,
        },
      },
      items: {
        include: {
          menuItem: { select: { name: true } },
        },
      },
    },
  });

  const paidRevenue = orders
    .filter((o) => o.paymentStatus === "PAID")
    .reduce((acc, o) => acc + o.totalAmount, 0);

  const pendingAmount = orders
    .filter((o) => o.paymentStatus === "UNPAID")
    .reduce((acc, o) => acc + o.totalAmount, 0);

  return {
    paidRevenue,
    pendingAmount,
    totalInvoices: orders.length,
    orders,
  };
}

export async function settleOrderPayment(orderId: string, paymentMethod: PaymentMethod) {
  const txRef = `STL${Date.now().toString().slice(-6)}${crypto.randomInt(
    100000,
    999999
  )}`;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.order.update({
      where: { id: orderId },
      data: {
        paymentStatus: "PAID",
        paymentMethod,
      },
    });

    await tx.paymentTransaction.updateMany({
      where: { orderId },
      data: {
        method: paymentMethod,
        transactionRef: txRef,
        status: "SETTLED",
      },
    });

    return updated;
  });
}
