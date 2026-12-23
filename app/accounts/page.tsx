"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  IndianRupee,
  Lock,
  ReceiptIndianRupee,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatCard } from "@/components/dashboard/StatCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { OrderDTO, PaymentMethod } from "@/types/order";
import { fetchAuthSession } from "@/lib/clientCache";
import { SessionUser } from "@/types/user";

interface AccountsData {
  summary: {
    paidRevenue: number;
    pendingAmount: number;
    totalGstCollected: number;
    paidCount: number;
    unpaidCount: number;
  };
  paymentMethods: Array<{ method: string; count: number; amount: number }>;
  branchLedger: Array<{
    branchId: string;
    branchName: string;
    paidAmount: number;
    unpaidAmount: number;
    orderCount: number;
  }>;
  orders: OrderDTO[];
}

export default function AccountsPortalPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [data, setData] = useState<AccountsData | null>(null);

  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>("UPI");

  const loadAccounts = useCallback(async () => {
    try {
      const [authJson, accRes] = await Promise.all([
        fetchAuthSession(),
        fetch("/api/accounts", { cache: "no-store" }),
      ]);
      if (authJson?.authenticated && authJson?.user) {
        setUser(authJson.user);
      }
      if (accRes.ok) {
        const accJson = await accRes.json();
        setData(accJson);
      }
    } finally {
      setAuthLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const isAccounts =
    user?.role === "ACCOUNTS" || user?.accountType === "ACCOUNTS";

  async function handleSettle(orderId: string) {
    setSettlingId(orderId);
    try {
      const res = await fetch("/api/billing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, paymentMethod: settleMethod }),
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to settle invoice."));
        return;
      }
      clearActionError();
      await loadAccounts();
    } catch {
      reportActionError("Network error while settling invoice.");
    } finally {
      setSettlingId(null);
    }
  }

  return (
    <DashboardLayout
      title="Accounts & Finance Portal"
      subtitle="Campus revenue ledger, GST reconciliation & invoice settlements"
    >
      {authLoaded && !isAccounts ? (
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-[#141728]">
            Accounts Portal Access Only
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Sign in via Accounts Portal to manage revenue ledgers and invoice settlements.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Collected Revenue"
              value={`₹${Math.round(data?.summary.paidRevenue ?? 0).toLocaleString("en-IN")}`}
              subtitle={`${data?.summary.paidCount ?? 0} settled invoices`}
              icon={<IndianRupee className="h-5 w-5" />}
            />
            <StatCard
              title="GST Collected"
              value={`₹${Math.round(data?.summary.totalGstCollected ?? 0).toLocaleString("en-IN")}`}
              icon={<ReceiptIndianRupee className="h-5 w-5" />}
              accentBg="bg-indigo-50 text-indigo-600"
            />
            <StatCard
              title="Pending Settlements"
              value={`₹${Math.round(data?.summary.pendingAmount ?? 0).toLocaleString("en-IN")}`}
              subtitle={`${data?.summary.unpaidCount ?? 0} unpaid invoices`}
              icon={<CheckCircle2 className="h-5 w-5" />}
              accentBg="bg-amber-50 text-amber-600"
            />
            <StatCard
              title="Total Invoices"
              value={(data?.summary.paidCount ?? 0) + (data?.summary.unpaidCount ?? 0)}
              subtitle={`${data?.summary.paidCount ?? 0} paid • ${data?.summary.unpaidCount ?? 0} unpaid`}
              icon={<CreditCard className="h-5 w-5" />}
              accentBg="bg-emerald-50 text-emerald-600"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Branch Ledger */}
            <Card className="p-5 lg:col-span-7">
              <h2 className="text-base font-extrabold text-[#141728]">
                Branch Revenue Ledger
              </h2>
              <div className="mt-4 divide-y divide-slate-100">
                {(data?.branchLedger ?? []).map((b) => (
                  <div
                    key={b.branchId}
                    className="flex items-center justify-between py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-extrabold text-[#141728]">
                        {b.branchName}
                      </p>
                      <p className="text-slate-500">{b.orderCount} orders</p>
                    </div>
                    <div className="text-right">
                      <p className="font-extrabold text-emerald-600">
                        ₹{Math.round(b.paidAmount).toLocaleString("en-IN")} paid
                      </p>
                      {b.unpaidAmount > 0 && (
                        <p className="text-[11px] font-semibold text-amber-600">
                          ₹{Math.round(b.unpaidAmount)} unpaid
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            {/* Payment Method Breakdown */}
            <Card className="p-5 lg:col-span-5">
              <h2 className="text-base font-extrabold text-[#141728]">
                Payment Method Breakdown
              </h2>
              <p className="text-xs text-slate-500">
                Settled revenue by payment channel
              </p>
              <div className="mt-4 divide-y divide-slate-100">
                {(data?.paymentMethods ?? []).length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">
                    No settled payments recorded yet.
                  </p>
                ) : (
                  (data?.paymentMethods ?? []).map((m) => (
                    <div
                      key={m.method}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-extrabold text-[#141728]">
                          {m.method}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {m.count} {m.count === 1 ? "invoice" : "invoices"}
                        </p>
                      </div>
                      <span className="font-extrabold text-emerald-600">
                        ₹{Math.round(m.amount).toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          {/* Invoice Settlement Table */}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <h2 className="text-base font-extrabold text-[#141728]">
                  Invoice Settlements
                </h2>
                <p className="text-xs text-slate-500">
                  All campus canteen invoices &amp; payment status
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold text-slate-500">Settle via:</span>
                <div className="w-[105px]">
                  <Select
                    value={settleMethod}
                    onChange={(e) =>
                      setSettleMethod(e.target.value as PaymentMethod)
                    }
                    className="h-8 rounded-lg px-2 text-xs"
                  >
                    <option value="CASH">CASH</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">CARD</option>
                  </Select>
                </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Canteen</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Tax</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(data?.orders ?? []).map((o) => (
                    <tr key={o.id}>
                      <td className="px-4 py-3 font-mono text-xs font-extrabold text-[#141728]">
                        {o.orderNumber}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {o.branch?.name || "Main"}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-700">
                        {o.customer?.name || "Guest"}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        ₹{o.tax}
                      </td>
                      <td className="px-4 py-3 text-sm font-extrabold text-[#F96D2F]">
                        ₹{o.totalAmount}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            o.paymentStatus === "PAID"
                              ? "success"
                              : o.paymentStatus === "REFUNDED"
                              ? "info"
                              : o.status === "CANCELLED"
                              ? "danger"
                              : "warning"
                          }
                        >
                          {o.status === "CANCELLED" && o.paymentStatus === "UNPAID"
                            ? "CANCELLED"
                            : o.paymentStatus}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {o.paymentStatus === "UNPAID" && o.status !== "CANCELLED" ? (
                          <Button
                            size="sm"
                            isLoading={settlingId === o.id}
                            onClick={() => handleSettle(o.id)}
                          >
                            Mark Paid
                          </Button>
                        ) : (
                          <span
                            className={`text-[11px] font-semibold ${
                              o.paymentStatus === "PAID"
                                ? "text-emerald-600"
                                : o.paymentStatus === "REFUNDED"
                                ? "text-sky-600"
                                : "text-slate-400"
                            }`}
                          >
                            {o.paymentStatus === "PAID"
                              ? o.paymentMethod || "PAID"
                              : o.paymentStatus === "REFUNDED"
                              ? "REFUNDED"
                              : "VOID"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}
    </DashboardLayout>
  );
}
