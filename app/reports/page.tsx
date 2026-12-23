"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  ClipboardList,
  Download,
  IndianRupee,
  Printer,
  ReceiptIndianRupee,
  Smartphone,
  TrendingUp,
  Utensils,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { SalesChart } from "@/components/dashboard/SalesChart";
import { PopularItems } from "@/components/dashboard/PopularItems";
import { StatCard } from "@/components/dashboard/StatCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { fetchAuthSession } from "@/lib/clientCache";
import { formatUpiMethodLabel } from "@/lib/upiLinks";
import { SessionUser } from "@/types/user";

type RangePreset = "today" | "7d" | "30d" | "month" | "all" | "custom";

interface ReportPayload {
  scope: {
    role: string;
    branchId: string | null;
    branchName: string;
    range: string;
    rangeLabel: string;
    from: string;
    to: string;
  };
  summary: {
    paidRevenue: number;
    pendingAmount: number;
    grossOrderValue: number;
    gstCollected: number;
    totalOrders: number;
    completedOrders: number;
    activeOrders: number;
    cancelledOrders: number;
    avgOrderValue: number;
    availableMenuCount: number;
    totalMenuCount: number;
  };
  paymentBreakdown: {
    upiPaidCount: number;
    upiPaidAmount: number;
    cashPaidCount: number;
    cashPaidAmount: number;
    cashDueCount: number;
    cashDueAmount: number;
    upiApps: Array<{ app: string; count: number; amount: number }>;
  };
  orderTypeBreakdown: {
    takeawayCount: number;
    takeawayAmount: number;
    dineInCount: number;
    dineInAmount: number;
  };
  dailyTrend: Array<{
    date: string;
    orders: number;
    paidRevenue: number;
    pendingAmount: number;
  }>;
  popularItems: Array<{
    id: string;
    name: string;
    category: string;
    ordersCount: number;
    revenue: number;
  }>;
  branchBreakdown: Array<{
    id: string;
    name: string;
    isOpen: boolean;
    orders: number;
    paidRevenue: number;
    pendingAmount: number;
    _count?: { orders: number; menuItems: number };
  }>;
  branches: Array<{ id: string; name: string }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    createdAt: string;
    createdAtIst: string;
    branchId: string | null;
    branchName: string;
    customerName: string;
    customerCode: string;
    orderType: string;
    status: string;
    paymentMethod: string;
    paymentStatus: string;
    upiApp: string | null;
    transactionRef: string | null;
    subtotal: number;
    tax: number;
    totalAmount: number;
    itemsSummary: string;
  }>;
}

const RANGE_OPTIONS: Array<{ id: RangePreset; label: string }> = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 Days" },
  { id: "30d", label: "30 Days" },
  { id: "month", label: "This Month" },
  { id: "all", label: "All Time" },
  { id: "custom", label: "Custom" },
];

export default function ReportsPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingCsv, setDownloadingCsv] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [range, setRange] = useState<RangePreset>("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [branchFilter, setBranchFilter] = useState<string>("ALL");

  const isAdmin =
    user?.role === "ADMIN" || user?.accountType === "ADMIN";
  const isManager =
    user?.role === "CANTEEN_MANAGER" ||
    user?.accountType === "CANTEEN_MANAGER";

  const buildQueryString = useCallback(
    (extraFormat?: "csv") => {
      const params = new URLSearchParams({ range });
      if (range === "custom" && fromDate && toDate) {
        params.set("from", fromDate);
        params.set("to", toDate);
      }
      if (isAdmin && branchFilter && branchFilter !== "ALL") {
        params.set("branchId", branchFilter);
      }
      if (extraFormat) {
        params.set("format", extraFormat);
      }
      return params.toString();
    },
    [range, fromDate, toDate, isAdmin, branchFilter]
  );

  const loadReport = useCallback(async () => {
    if (range === "custom" && (!fromDate || !toDate)) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports?${buildQueryString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setError(err?.error || "Unable to load reports.");
        return;
      }
      const data = (await res.json()) as ReportPayload;
      setReport(data);
    } catch {
      setError("Network error while loading report data.");
    } finally {
      setLoading(false);
    }
  }, [range, fromDate, toDate, buildQueryString]);

  useEffect(() => {
    fetchAuthSession().then((authData) => {
      if (authData?.authenticated && authData?.user) {
        setUser(authData.user);
      }
    });
  }, []);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  async function handleDownloadCsv() {
    setDownloadingCsv(true);
    setError(null);
    try {
      const res = await fetch(`/api/reports?${buildQueryString("csv")}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setError(err?.error || "Failed to export CSV report.");
        return;
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const filename = match?.[1] || "canteenx-report.csv";

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Network error while downloading CSV report.");
    } finally {
      setDownloadingCsv(false);
    }
  }

  function handlePrintPdf() {
    if (typeof window !== "undefined") {
      window.print();
    }
  }

  const summary = report?.summary;
  const payment = report?.paymentBreakdown;
  const orderTypes = report?.orderTypeBreakdown;
  const dailyTrend = report?.dailyTrend ?? [];
  const maxDailyTotal = Math.max(
    1,
    ...dailyTrend.map((d) => d.paidRevenue + d.pendingAmount)
  );

  return (
    <DashboardLayout
      title="Reports & Analytics"
      subtitle={
        isManager && user?.branchName
          ? `Sales, GST, payment breakdown & downloadable reports exclusively for ${user.branchName}`
          : "Campus canteen sales, GST, payment breakdown & downloadable reports"
      }
    >
      <div className="space-y-6">
        {/* Print-only Report Masthead for Clean Save-as-PDF */}
        <div className="hidden print:block border-b border-slate-300 pb-3 mb-4">
          <h1 className="text-xl font-extrabold text-[#141728]">
            CanteenX Sales &amp; Tax Report — {report?.scope.branchName || user?.branchName || "Campus"}
          </h1>
          <p className="text-xs text-slate-600">
            Period: {report?.scope.rangeLabel || range} • Generated:{" "}
            {new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST
          </p>
        </div>

        {/* Filter & Export Controls */}
        <Card className="p-4 space-y-3 print:hidden">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 mr-1">
                <Calendar className="h-3.5 w-3.5 text-[#F96D2F]" />
                Period:
              </span>
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRange(opt.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    range === opt.id
                      ? "bg-[#F96D2F] text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
              {isAdmin && (report?.branches?.length ?? 0) > 0 && (
                <div className="w-full sm:w-52">
                  <Select
                    value={branchFilter}
                    onChange={(e) => setBranchFilter(e.target.value)}
                    className="h-9 text-xs font-bold"
                  >
                    <option value="ALL">All Campus Canteens</option>
                    {report?.branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handlePrintPdf}
                disabled={loading || !report}
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Print / Save PDF</span>
              </Button>

              <Button
                type="button"
                size="sm"
                isLoading={downloadingCsv}
                disabled={loading || !report}
                onClick={handleDownloadCsv}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download CSV</span>
              </Button>
            </div>
          </div>

          {range === "custom" && (
            <div className="flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-500">
                  From Date (IST)
                </label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#141728]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-500">
                  To Date (IST)
                </label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#141728]"
                />
              </div>
            </div>
          )}
        </Card>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {/* 4 Summary KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Collected Revenue"
            value={`₹${(summary?.paidRevenue ?? 0).toLocaleString("en-IN")}`}
            subtitle={`GST included: ₹${(summary?.gstCollected ?? 0).toLocaleString("en-IN")}`}
            icon={<IndianRupee className="h-5 w-5" />}
          />
          <StatCard
            title="Pending Cash Due"
            value={`₹${(summary?.pendingAmount ?? 0).toLocaleString("en-IN")}`}
            subtitle={`${payment?.cashDueCount ?? 0} unpaid counter ${(payment?.cashDueCount ?? 0) === 1 ? "order" : "orders"}`}
            icon={<ReceiptIndianRupee className="h-5 w-5" />}
            accentBg="bg-amber-50 text-amber-600"
          />
          <StatCard
            title="Valid Orders"
            value={summary?.totalOrders ?? 0}
            subtitle={`${summary?.completedOrders ?? 0} completed • ${summary?.activeOrders ?? 0} active`}
            icon={<ClipboardList className="h-5 w-5" />}
            accentBg="bg-indigo-50 text-indigo-600"
          />
          <StatCard
            title="Avg Order Value"
            value={`₹${(summary?.avgOrderValue ?? 0).toLocaleString("en-IN")}`}
            subtitle={`${summary?.availableMenuCount ?? 0}/${summary?.totalMenuCount ?? 0} dishes active`}
            icon={<TrendingUp className="h-5 w-5" />}
            accentBg="bg-emerald-50 text-emerald-600"
          />
        </div>

        {/* Daily Sales Trend + Payment & Order Type Breakdown */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="p-5 lg:col-span-7">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#141728]">
                  Daily Sales Trend (IST)
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {report?.scope.rangeLabel || "Selected period"} • Paid vs Pending Cash
                </p>
              </div>
              <Badge variant="info">
                Gross ₹{(summary?.grossOrderValue ?? 0).toLocaleString("en-IN")}
              </Badge>
            </div>

            {dailyTrend.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">
                No order activity recorded in this period.
              </p>
            ) : (
              <div className="mt-5 space-y-3">
                {dailyTrend.slice(-14).map((day) => {
                  const totalDay = day.paidRevenue + day.pendingAmount;
                  const paidPct = Math.round((day.paidRevenue / maxDailyTotal) * 100);
                  const pendingPct = Math.round(
                    (day.pendingAmount / maxDailyTotal) * 100
                  );
                  return (
                    <div key={day.date} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-[#141728]">
                          {day.date}
                        </span>
                        <span className="font-semibold text-slate-600">
                          {day.orders} {day.orders === 1 ? "order" : "orders"} •{" "}
                          <strong className="text-emerald-700">
                            ₹{Math.round(day.paidRevenue)} paid
                          </strong>
                          {day.pendingAmount > 0 && (
                            <span className="text-amber-700">
                              {" "}
                              + ₹{Math.round(day.pendingAmount)} due
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        {day.paidRevenue > 0 && (
                          <div
                            className="h-full bg-emerald-500"
                            style={{ width: `${Math.max(4, paidPct)}%` }}
                          />
                        )}
                        {day.pendingAmount > 0 && (
                          <div
                            className="h-full bg-amber-400"
                            style={{
                              width: `${Math.max(totalDay > 0 ? 4 : 0, pendingPct)}%`,
                            }}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="p-5 space-y-4 lg:col-span-5">
            <h2 className="text-base font-extrabold text-[#141728]">
              Payment &amp; Order Channels
            </h2>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                <span className="flex items-center gap-2 font-bold text-[#141728]">
                  <Smartphone className="h-4 w-4 text-indigo-600" />
                  UPI Paid ({payment?.upiPaidCount ?? 0})
                </span>
                <span className="font-extrabold text-emerald-700">
                  ₹{(payment?.upiPaidAmount ?? 0).toLocaleString("en-IN")}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5">
                <span className="flex items-center gap-2 font-bold text-[#141728]">
                  <IndianRupee className="h-4 w-4 text-emerald-600" />
                  Cash Settled ({payment?.cashPaidCount ?? 0})
                </span>
                <span className="font-extrabold text-emerald-700">
                  ₹{(payment?.cashPaidAmount ?? 0).toLocaleString("en-IN")}
                </span>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-amber-50/60 px-3.5 py-2.5">
                <span className="flex items-center gap-2 font-bold text-amber-900">
                  <ReceiptIndianRupee className="h-4 w-4 text-amber-600" />
                  Cash Due ({payment?.cashDueCount ?? 0})
                </span>
                <span className="font-extrabold text-amber-800">
                  ₹{(payment?.cashDueAmount ?? 0).toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3 text-xs">
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-[11px] font-bold text-slate-500">
                  Counter Pickup
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[#141728]">
                  {orderTypes?.takeawayCount ?? 0} orders
                </p>
                <p className="text-[11px] font-semibold text-[#F96D2F]">
                  ₹{(orderTypes?.takeawayAmount ?? 0).toLocaleString("en-IN")}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
                  <Utensils className="h-3 w-3" />
                  Dine-In
                </p>
                <p className="mt-0.5 text-sm font-extrabold text-[#141728]">
                  {orderTypes?.dineInCount ?? 0} orders
                </p>
                <p className="text-[11px] font-semibold text-[#F96D2F]">
                  ₹{(orderTypes?.dineInAmount ?? 0).toLocaleString("en-IN")}
                </p>
              </div>
            </div>

            {(payment?.upiApps?.length ?? 0) > 0 && (
              <div className="border-t border-slate-100 pt-3 space-y-1.5">
                <p className="text-[11px] font-bold uppercase text-slate-400">
                  UPI App Breakdown
                </p>
                {payment!.upiApps.map((app) => (
                  <div
                    key={app.app}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-[#141728]">
                      {app.app} ({app.count})
                    </span>
                    <span className="font-semibold text-slate-700">
                      ₹{Math.round(app.amount).toLocaleString("en-IN")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Canteen Order Volume & Popular Dishes */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SalesChart branches={report?.branchBreakdown ?? []} />
          <PopularItems
            items={report?.popularItems ?? []}
            branchName={
              isManager
                ? user?.branchName
                : branchFilter !== "ALL"
                ? report?.scope.branchName
                : null
            }
          />
        </div>

        {/* Itemized Order Report Ledger */}
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-base font-extrabold text-[#141728]">
                Itemized Order Ledger ({report?.orders.length ?? 0})
              </h2>
              <p className="text-xs text-slate-500">
                Complete transaction log matching the selected period — exported in CSV &amp; PDF downloads
              </p>
            </div>
            {(summary?.cancelledOrders ?? 0) > 0 && (
              <Badge variant="danger">
                {summary?.cancelledOrders} Cancelled
              </Badge>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Date &amp; Time (IST)</th>
                  {!isManager && <th className="px-4 py-3">Canteen</th>}
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Items</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td
                      colSpan={isManager ? 7 : 8}
                      className="px-4 py-8 text-center text-slate-400"
                    >
                      Loading report rows...
                    </td>
                  </tr>
                ) : (report?.orders.length ?? 0) === 0 ? (
                  <tr>
                    <td
                      colSpan={isManager ? 7 : 8}
                      className="px-4 py-8 text-center text-slate-400"
                    >
                      No orders found for this period.
                    </td>
                  </tr>
                ) : (
                  report!.orders.map((order) => (
                    <tr key={order.id}>
                      <td className="px-4 py-3 font-mono font-extrabold text-[#141728]">
                        {order.orderNumber}
                      </td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {order.createdAtIst}
                      </td>
                      {!isManager && (
                        <td className="px-4 py-3 font-semibold text-slate-700">
                          {order.branchName}
                        </td>
                      )}
                      <td className="px-4 py-3 text-slate-700">
                        {order.customerName}
                      </td>
                      <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                        {order.itemsSummary}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-[#141728]">
                            {order.upiApp
                              ? formatUpiMethodLabel(
                                  order.upiApp,
                                  order.paymentMethod
                                )
                              : order.paymentMethod}
                          </span>
                          <Badge
                            variant={
                              order.paymentStatus === "PAID"
                                ? "success"
                                : "warning"
                            }
                          >
                            {order.paymentStatus}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-extrabold text-[#F96D2F]">
                        ₹{order.totalAmount}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            order.status === "COMPLETED" ||
                            order.status === "READY" ||
                            order.status === "SERVED"
                              ? "success"
                              : order.status === "CANCELLED"
                              ? "danger"
                              : "orange"
                          }
                        >
                          {order.status}
                        </Badge>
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
