"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, IndianRupee, ReceiptIndianRupee } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatCard } from "@/components/dashboard/StatCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { OrderDTO, PaymentMethod } from "@/types/order";
import { SessionUser } from "@/types/user";

export default function BillingPage() {
  const [paidRevenue, setPaidRevenue] = useState(0);
  const [pendingAmount, setPendingAmount] = useState(0);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [filter, setFilter] = useState<"ALL" | "PAID" | "UNPAID">("ALL");
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>("CASH");

  const loadBilling = useCallback(async () => {
    const res = await fetch("/api/billing", { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    setPaidRevenue(data.paidRevenue ?? 0);
    setPendingAmount(data.pendingAmount ?? 0);
    setOrders(data.orders ?? []);
  }, []);

  useEffect(() => {
    fetch("/api/auth/login", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.authenticated && d?.user) setUser(d.user);
      })
      .catch(() => {});

    loadBilling();
    const interval = setInterval(loadBilling, 8000);
    return () => clearInterval(interval);
  }, [loadBilling]);

  async function handleSettle(orderId: string) {
    setSettlingId(orderId);
    try {
      const res = await fetch("/api/billing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, paymentMethod: settleMethod }),
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to settle payment."));
        return;
      }
      clearActionError();
      await loadBilling();
    } catch {
      reportActionError("Network error while settling bill.");
    } finally {
      setSettlingId(null);
    }
  }

  const visibleOrders = useMemo(() => {
    if (filter === "ALL") return orders;
    return orders.filter((o) => o.paymentStatus === filter);
  }, [orders, filter]);

  const isManager =
    user?.role === "CANTEEN_MANAGER" ||
    user?.accountType === "CANTEEN_MANAGER";

  return (
    <DashboardLayout
      title="Billing & POS"
      subtitle={
        isManager && user?.branchName
          ? `Paid digital coupons and counter invoices for ${user.branchName}`
          : "Paid digital coupons and campus canteen invoices"
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StatCard
            title="Collected Revenue"
            value={`₹${Math.round(paidRevenue).toLocaleString("en-IN")}`}
            icon={<IndianRupee className="h-5 w-5" />}
          />
          <StatCard
            title="Pending Settlements"
            value={`₹${Math.round(pendingAmount).toLocaleString("en-IN")}`}
            icon={<ReceiptIndianRupee className="h-5 w-5" />}
            accentBg="bg-amber-50 text-amber-600"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(["ALL", "PAID", "UNPAID"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  filter === tab
                    ? "bg-[#F96D2F] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                {tab === "ALL" ? `All (${orders.length})` : tab}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-slate-500">Settle Method:</span>
            <select
              value={settleMethod}
              onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-[#141728]"
            >
              <option value="CASH">CASH</option>
              <option value="UPI">UPI</option>
            </select>
          </div>
        </div>

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Invoice / Order</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Branch</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-4 py-8 text-center text-xs text-slate-400"
                    >
                      No invoices found.
                    </td>
                  </tr>
                ) : (
                  visibleOrders.map((order) => (
                    <tr key={order.id}>
                      <td className="px-4 py-3 font-mono text-xs font-extrabold text-[#141728]">
                        {order.orderNumber}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {order.customer?.name || "Guest"}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {order.branch?.name || "Campus Canteen"}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <div>
                          <span>
                            {order.paymentTransaction?.upiApp
                              ? `${order.paymentTransaction.upiApp} UPI`
                              : order.paymentMethod || "UPI"}
                          </span>
                          {order.paymentTransaction?.transactionRef && (
                            <p className="font-mono text-[10px] font-medium text-slate-400">
                              {order.paymentTransaction.transactionRef}
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm font-extrabold text-[#F96D2F]">
                        ₹{order.totalAmount}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            order.paymentStatus === "PAID"
                              ? "success"
                              : "warning"
                          }
                        >
                          {order.paymentStatus}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {order.paymentStatus === "UNPAID" ? (
                          <Button
                            size="sm"
                            isLoading={settlingId === order.id}
                            onClick={() => handleSettle(order.id)}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Mark Paid</span>
                          </Button>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-600">
                            Settled
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
