"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  MapPin,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Store,
  XCircle,
} from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  DishIllustration,
  getFoodImagePath,
  VegIndicator,
} from "@/components/menu/FoodArtwork";
import {
  formatOrderDateTime,
  formatRelativeOrderDateTime,
  getIstDateKey,
} from "@/lib/istTime";
import { BranchDTO, MenuItemDTO } from "@/types/menu";
import { OrderDTO, OrderSummaryDTO } from "@/types/order";
import { OrderTrackerBar } from "./OrderTrackerBar";

export interface ReorderPayload {
  branch: BranchDTO;
  items: Array<{
    menuItem: MenuItemDTO;
    quantity: number;
    previousUnitPrice: number;
  }>;
  unavailableItems: string[];
  priceChanges: Array<{ name: string; oldPrice: number; newPrice: number }>;
}

type StatusTab = "ALL" | "ACTIVE" | "COMPLETED" | "CANCELLED";
type DatePreset = "ALL" | "TODAY" | "WEEK" | "CUSTOM";

const CANCEL_REASONS = [
  "Ordered by mistake",
  "Changed my mind",
  "Taking too long",
  "Need to modify items",
];

interface MyOrdersPanelProps {
  orders?: OrderDTO[];
  onOrdersChange?: (orders: OrderDTO[]) => void;
  onSelectCoupon: (order: OrderDTO) => void;
  onRateOrder: (order: OrderDTO) => void;
  onReorder?: (payload: ReorderPayload) => void;
  embeddedInModal?: boolean;
}

function getStatusBadgeVariant(
  status: OrderDTO["status"]
): "success" | "warning" | "danger" | "orange" | "info" {
  switch (status) {
    case "COMPLETED":
    case "SERVED":
    case "READY":
      return "success";
    case "CANCELLED":
      return "danger";
    case "PENDING":
      return "warning";
    default:
      return "orange";
  }
}

export function MyOrdersPanel({
  orders: externalOrders,
  onOrdersChange,
  onSelectCoupon,
  onRateOrder,
  onReorder,
  embeddedInModal = false,
}: MyOrdersPanelProps) {
  const [orders, setOrders] = useState<OrderDTO[]>(externalOrders ?? []);
  const [summary, setSummary] = useState<OrderSummaryDTO | null>(null);
  const [loading, setLoading] = useState(externalOrders === undefined);
  const [refreshing, setRefreshing] = useState(false);

  const [statusTab, setStatusTab] = useState<StatusTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [datePreset, setDatePreset] = useState<DatePreset>("ALL");
  const [customDate, setCustomDate] = useState(() => getIstDateKey());

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [submittingCancelId, setSubmittingCancelId] = useState<string | null>(
    null
  );
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success" | "info";
    text: string;
  } | null>(null);

  useEffect(() => {
    if (externalOrders) {
      setOrders(externalOrders);
    }
  }, [externalOrders]);

  const dateRangeParams = useMemo(() => {
    const todayKey = getIstDateKey();
    if (datePreset === "TODAY") {
      return { dateFrom: todayKey, dateTo: todayKey };
    }
    if (datePreset === "WEEK") {
      const weekAgo = getIstDateKey(new Date(Date.now() - 6 * 86_400_000));
      return { dateFrom: weekAgo, dateTo: todayKey };
    }
    if (datePreset === "CUSTOM" && customDate) {
      return { dateFrom: customDate, dateTo: customDate };
    }
    return {};
  }, [datePreset, customDate]);

  const fetchOrdersFromApi = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setRefreshing(true);
      try {
        const params = new URLSearchParams({
          mine: "true",
          summary: "true",
        });
        if (statusTab !== "ALL") params.set("statusGroup", statusTab);
        if (searchQuery.trim()) params.set("search", searchQuery.trim());
        if (dateRangeParams.dateFrom) {
          params.set("dateFrom", dateRangeParams.dateFrom);
        }
        if (dateRangeParams.dateTo) {
          params.set("dateTo", dateRangeParams.dateTo);
        }

        const res = await fetch(`/api/orders?${params.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = await res.json();
        const nextOrders = Array.isArray(data.orders) ? data.orders : [];
        setOrders(nextOrders);
        onOrdersChange?.(nextOrders);
        if (data.summary) setSummary(data.summary);
      } catch {
        // ignore transient network errors
      } finally {
        setLoading(false);
        if (showSpinner) setRefreshing(false);
      }
    },
    [statusTab, searchQuery, dateRangeParams, onOrdersChange]
  );

  useEffect(() => {
    const debounce = setTimeout(() => {
      fetchOrdersFromApi(false);
    }, 180);
    return () => clearTimeout(debounce);
  }, [fetchOrdersFromApi]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchOrdersFromApi(false);
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [fetchOrdersFromApi]);

  function toggleExpanded(orderId: string) {
    setExpandedIds((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  }

  async function handleConfirmCancel(orderId: string) {
    setSubmittingCancelId(orderId);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: cancelReason }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Unable to cancel order.",
        });
        return;
      }
      setCancellingOrderId(null);
      setFeedback({
        type: "success",
        text:
          data.order?.paymentStatus === "REFUNDED"
            ? `Order ${data.order.orderNumber} cancelled. UPI refund initiated.`
            : `Order ${data.order?.orderNumber || ""} cancelled successfully.`,
      });
      await fetchOrdersFromApi(false);
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while cancelling order.",
      });
    } finally {
      setSubmittingCancelId(null);
    }
  }

  async function handleReorderClick(orderId: string) {
    if (!onReorder) return;
    setReorderingId(orderId);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}/reorder`,
        {
          method: "POST",
          cache: "no-store",
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Unable to reorder items.",
        });
        return;
      }
      onReorder(data as ReorderPayload);
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while preparing reorder.",
      });
    } finally {
      setReorderingId(null);
    }
  }

  function handlePrintReceipt(order: OrderDTO) {
    if (typeof window === "undefined") return;
    const itemLines = order.items
      .map(
        (i) =>
          `<tr><td style="padding:6px 0">${i.menuItem?.name || "Item"} × ${i.quantity}</td><td style="text-align:right;padding:6px 0">₹${i.totalPrice}</td></tr>`
      )
      .join("");
    const html = `<!doctype html><html><head><title>Receipt ${order.orderNumber}</title></head><body style="font-family:system-ui,sans-serif;max-width:420px;margin:24px auto;color:#141728"><h2 style="margin:0 0 4px">CanteenX Order Receipt</h2><p style="margin:0 0 14px;color:#64748b;font-size:13px">${order.branch?.name || "Campus Canteen"} • ${formatOrderDateTime(order.createdAt)} IST</p><hr style="border:none;border-top:1px dashed #cbd5e1"/><p style="font-size:13px"><strong>Order ID:</strong> ${order.orderNumber}<br/><strong>Pass Token:</strong> ${order.couponToken || "—"}<br/><strong>Status:</strong> ${order.status}<br/><strong>Payment:</strong> ${order.paymentMethod || "UPI"} (${order.paymentStatus})${order.paymentTransaction?.transactionRef ? `<br/><strong>UTR / Ref:</strong> ${order.paymentTransaction.transactionRef}` : ""}</p><hr style="border:none;border-top:1px dashed #cbd5e1"/><table style="width:100%;font-size:13px;border-collapse:collapse">${itemLines}</table><hr style="border:none;border-top:1px dashed #cbd5e1"/><table style="width:100%;font-size:13px"><tr><td>Subtotal</td><td style="text-align:right">₹${order.subtotal}</td></tr><tr><td>Tax / GST</td><td style="text-align:right">₹${order.tax}</td></tr>${order.discount > 0 ? `<tr><td>Discount</td><td style="text-align:right">-₹${order.discount}</td></tr>` : ""}<tr><td style="padding-top:8px;font-weight:800;font-size:15px">Total</td><td style="padding-top:8px;text-align:right;font-weight:800;font-size:15px;color:#F96D2F">₹${order.totalAmount}</td></tr></table><script>window.print()</script></body></html>`;
    const popup = window.open("", "_blank", "width=480,height=640");
    if (popup) {
      popup.document.write(html);
      popup.document.close();
    }
  }

  const computedSummary = useMemo(() => {
    if (summary) return summary;
    let active = 0;
    let completed = 0;
    let cancelled = 0;
    let totalSpent = 0;
    for (const o of orders) {
      if (o.status === "CANCELLED") cancelled += 1;
      else if (o.status === "COMPLETED") {
        completed += 1;
        totalSpent += o.totalAmount;
      } else {
        active += 1;
        totalSpent += o.totalAmount;
      }
    }
    return {
      total: orders.length,
      active,
      completed,
      cancelled,
      totalSpent: Math.round(totalSpent),
    };
  }, [summary, orders]);

  return (
    <div className="space-y-4">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
            Total Orders
          </p>
          <p className="text-base font-extrabold text-[#141728]">
            {computedSummary.total}
          </p>
        </div>
        <div className="rounded-xl border border-orange-200/70 bg-[#FFF5EF] px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#F96D2F]">
            Live Active
          </p>
          <p className="text-base font-extrabold text-[#F96D2F]">
            {computedSummary.active}
          </p>
        </div>
        <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/60 px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
            Completed
          </p>
          <p className="text-base font-extrabold text-emerald-700">
            {computedSummary.completed}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-3 py-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
            Total Spent
          </p>
          <p className="text-base font-extrabold text-[#141728]">
            ₹{computedSummary.totalSpent}
          </p>
        </div>
      </div>

      {/* Filters Bar: Status Tabs + Search + Date Filter */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: "ALL", label: "All", count: computedSummary.total },
                { key: "ACTIVE", label: "Active", count: computedSummary.active },
                {
                  key: "COMPLETED",
                  label: "Completed",
                  count: computedSummary.completed,
                },
                {
                  key: "CANCELLED",
                  label: "Cancelled",
                  count: computedSummary.cancelled,
                },
              ] as Array<{ key: StatusTab; label: string; count: number }>
            ).map((tab) => {
              const active = statusTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStatusTab(tab.key)}
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? "bg-[#141728] text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => fetchOrdersFromApi(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                refreshing ? "animate-spin text-[#F96D2F]" : ""
              }`}
            />
            <span>Sync</span>
          </button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search order #, pass, canteen, or dish..."
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs font-medium text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#F96D2F] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: "ALL", label: "All Dates" },
                { key: "TODAY", label: "Today" },
                { key: "WEEK", label: "7 Days" },
                { key: "CUSTOM", label: "Pick Date" },
              ] as Array<{ key: DatePreset; label: string }>
            ).map((preset) => (
              <button
                key={preset.key}
                type="button"
                onClick={() => setDatePreset(preset.key)}
                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                  datePreset === preset.key
                    ? "bg-[#F96D2F] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                {preset.label}
              </button>
            ))}

            {datePreset === "CUSTOM" && (
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="h-8 rounded-xl border border-slate-200 bg-white px-2 text-xs font-semibold text-[#141728] outline-none focus:border-[#F96D2F]"
              />
            )}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
            feedback.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-700"
              : feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-sky-200 bg-sky-50 text-sky-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Orders List */}
      <div
        className={
          embeddedInModal
            ? "max-h-[54vh] space-y-3 overflow-y-auto pr-1"
            : "space-y-4"
        }
      >
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-32 animate-pulse rounded-2xl bg-slate-100"
              />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center px-4">
            <Sparkles className="mx-auto h-8 w-8 text-[#F96D2F]" />
            <p className="mt-2 text-sm font-bold text-[#141728]">
              {statusTab === "ALL" && !searchQuery && datePreset === "ALL"
                ? "No orders placed yet"
                : "No matching orders found"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {statusTab === "ALL" && !searchQuery && datePreset === "ALL"
                ? "Select a canteen branch to place your first pre-order!"
                : "Try clearing filters or selecting All Dates."}
            </p>
          </div>
        ) : (
          orders.map((order) => {
            const branchReview = order.reviews?.find(
              (r) => r.targetType === "BRANCH"
            );
            const hasAnyReview = (order.reviews?.length ?? 0) > 0;
            const isExpanded = Boolean(expandedIds[order.id]);
            const canCancel =
              order.status === "PENDING" || order.status === "PREPARING";
            const paymentLabel =
              order.paymentMethod === "CASH"
                ? "Cash at Counter"
                : order.paymentTransaction?.upiApp
                ? `${order.paymentTransaction.upiApp} UPI`
                : order.paymentMethod || "UPI";

            return (
              <div
                key={order.id}
                className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-2xs transition hover:border-[#F96D2F]/50"
              >
                {/* Header Row: Order #, Date & Time, Status Badge */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-[#141728]">
                        {order.orderNumber}
                      </span>
                      {order.couponToken && (
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                          Pass: {order.couponToken}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                        <Store className="h-3.5 w-3.5 text-[#F96D2F]" />
                        {order.branch?.name || "Campus Canteen"}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                        <Calendar className="h-3.5 w-3.5 text-slate-400" />
                        {formatRelativeOrderDateTime(order.createdAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <Badge variant={getStatusBadgeVariant(order.status)}>
                      {order.status}
                    </Badge>
                    <span className="text-[10px] font-semibold text-slate-400">
                      {order.orderType === "DINE_IN"
                        ? order.table
                          ? `Dine-In • ${order.table.label || `Table ${order.table.tableNumber}`}`
                          : "Dine-In"
                        : "Counter Pickup"}
                    </span>
                  </div>
                </div>

                {/* Live Progress Tracker (Swiggy/Zomato/Flipkart style) */}
                <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2">
                  <OrderTrackerBar
                    status={order.status}
                    orderType={order.orderType}
                    paymentStatus={order.paymentStatus}
                    compact
                  />
                </div>

                {/* Items List with real thumbnails */}
                <div className="mt-3 space-y-2">
                  {order.items.map((item) => {
                    const imgSrc = getFoodImagePath(
                      item.menuItem?.iconKey,
                      item.menuItem?.image,
                      item.menuItem?.name
                    );
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={item.menuItem?.name || "Dish"}
                              className="h-9 w-9 shrink-0 rounded-lg border border-slate-200/80 object-cover"
                            />
                          ) : (
                            <div className="scale-50 -m-3 shrink-0">
                              <DishIllustration
                                iconKey={item.menuItem?.iconKey}
                              />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <VegIndicator
                                isVeg={item.menuItem?.isVeg ?? true}
                              />
                              <span className="truncate font-semibold text-[#141728]">
                                {item.menuItem?.name || "Item"}
                              </span>
                              <span className="shrink-0 font-bold text-slate-500">
                                × {item.quantity}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-400">
                              ₹{item.unitPrice} each
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 font-bold text-[#141728]">
                          ₹{item.totalPrice}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Inline Cancel Confirmation */}
                {cancellingOrderId === order.id && (
                  <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50/70 p-3 space-y-2">
                    <p className="text-xs font-bold text-rose-800">
                      Cancel order {order.orderNumber}?
                    </p>
                    <select
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      className="h-8 w-full rounded-lg border border-rose-200 bg-white px-2 text-xs font-medium text-[#141728] outline-none"
                    >
                      {CANCEL_REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setCancellingOrderId(null)}
                        className="rounded-lg px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-white cursor-pointer"
                      >
                        Keep Order
                      </button>
                      <Button
                        size="sm"
                        variant="danger"
                        isLoading={submittingCancelId === order.id}
                        onClick={() => handleConfirmCancel(order.id)}
                        className="h-7 px-3 text-xs"
                      >
                        Confirm Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {/* Expandable Bill & Metadata Drawer */}
                {isExpanded && (
                  <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs space-y-2">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Ordered On</span>
                      <span className="font-semibold text-[#141728]">
                        {formatOrderDateTime(order.createdAt)} IST
                      </span>
                    </div>
                    {order.branch?.location && (
                      <div className="flex items-center justify-between text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-slate-400" />
                          Outlet Location
                        </span>
                        <span className="font-semibold text-[#141728]">
                          {order.branch.location}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <CreditCard className="h-3 w-3 text-slate-400" />
                        Payment Mode
                      </span>
                      <span className="font-semibold text-[#141728]">
                        {paymentLabel} • {order.paymentStatus}
                      </span>
                    </div>
                    {order.paymentTransaction?.transactionRef && (
                      <div className="flex items-center justify-between text-slate-600">
                        <span>UTR / Txn Ref</span>
                        <span className="font-mono font-bold text-slate-700">
                          {order.paymentTransaction.transactionRef}
                        </span>
                      </div>
                    )}
                    <div className="border-t border-slate-200/80 pt-2 space-y-1">
                      <div className="flex justify-between text-slate-600">
                        <span>Item Subtotal</span>
                        <span>₹{order.subtotal}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Taxes &amp; GST</span>
                        <span>₹{order.tax}</span>
                      </div>
                      {order.discount > 0 && (
                        <div className="flex justify-between text-emerald-700 font-semibold">
                          <span>Discount</span>
                          <span>-₹{order.discount}</span>
                        </div>
                      )}
                      <div className="flex justify-between font-extrabold text-[#141728] pt-1 border-t border-slate-200/60">
                        <span>Bill Total</span>
                        <span className="text-[#F96D2F]">
                          ₹{order.totalAmount}
                        </span>
                      </div>
                    </div>
                    {order.notes && (
                      <p className="text-[11px] text-slate-500 pt-1">
                        <span className="font-semibold">Note:</span>{" "}
                        {order.notes}
                      </p>
                    )}
                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handlePrintReceipt(order)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Printer className="h-3 w-3" />
                        <span>Print Receipt</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Footer Row: Total + Actions */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-[#F96D2F]">
                      ₹{order.totalAmount}
                    </span>
                    <Badge
                      variant={
                        order.paymentStatus === "PAID"
                          ? "success"
                          : order.paymentStatus === "REFUNDED"
                          ? "info"
                          : "warning"
                      }
                    >
                      {paymentLabel} • {order.paymentStatus}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => toggleExpanded(order.id)}
                      className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-500 hover:text-[#141728] cursor-pointer"
                    >
                      <Receipt className="h-3 w-3" />
                      <span>Bill</span>
                      {isExpanded ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {canCancel && cancellingOrderId !== order.id && (
                      <button
                        type="button"
                        onClick={() => setCancellingOrderId(order.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700 transition hover:bg-rose-100 cursor-pointer"
                      >
                        <XCircle className="h-3 w-3" />
                        <span>Cancel</span>
                      </button>
                    )}

                    {onReorder && (
                      <button
                        type="button"
                        disabled={reorderingId === order.id}
                        onClick={() => handleReorderClick(order.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#F96D2F]/30 bg-[#FFF5EF] px-2.5 py-1 text-xs font-bold text-[#F96D2F] transition hover:bg-[#FFE8DC] disabled:opacity-50 cursor-pointer"
                      >
                        <RotateCcw
                          className={`h-3 w-3 ${
                            reorderingId === order.id ? "animate-spin" : ""
                          }`}
                        />
                        <span>Reorder</span>
                      </button>
                    )}

                    {order.status !== "CANCELLED" && (
                      <button
                        type="button"
                        onClick={() => onRateOrder(order)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                          hasAnyReview
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "bg-amber-50 text-amber-700 hover:bg-amber-100"
                        }`}
                      >
                        <Star
                          className={`h-3 w-3 ${
                            hasAnyReview
                              ? "fill-emerald-600 text-emerald-600"
                              : "fill-amber-500 text-amber-500"
                          }`}
                        />
                        <span>
                          {branchReview
                            ? `${branchReview.rating}★ • Edit`
                            : hasAnyReview
                            ? "Rated • Edit"
                            : "Rate & Review"}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectCoupon(order)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#141728] px-2.5 py-1 text-xs font-bold text-white transition hover:bg-[#232844] cursor-pointer"
                    >
                      <QrCode className="h-3 w-3 text-[#FF8749]" />
                      <span>QR Coupon</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {!embeddedInModal && (
        <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <Clock className="h-3 w-3" />
          <span>Live order status syncs automatically every 8 seconds (IST)</span>
        </p>
      )}
    </div>
  );
}

export function MyOrdersModal({
  open,
  onClose,
  orders,
  onOrdersChange,
  onSelectCoupon,
  onRateOrder,
  onReorder,
}: {
  open: boolean;
  onClose: () => void;
  orders: OrderDTO[];
  onOrdersChange?: (orders: OrderDTO[]) => void;
  onSelectCoupon: (order: OrderDTO) => void;
  onRateOrder: (order: OrderDTO) => void;
  onReorder?: (payload: ReorderPayload) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="My Campus Orders"
      className="max-w-2xl"
    >
      {open && (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Real-time order tracking, bills &amp; 1-tap reorder</span>
            <Link
              href="/my-orders"
              onClick={onClose}
              className="font-bold text-[#F96D2F] hover:underline"
            >
              Open Full Orders Page →
            </Link>
          </div>
          <MyOrdersPanel
            orders={orders}
            onOrdersChange={onOrdersChange}
            onSelectCoupon={onSelectCoupon}
            onRateOrder={onRateOrder}
            onReorder={onReorder}
            embeddedInModal
          />
        </div>
      )}
    </Modal>
  );
}
