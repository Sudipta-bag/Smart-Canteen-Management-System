"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ClipboardList,
  RefreshCw,
  ShoppingBag,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { formatOrderDateTime } from "@/lib/istTime";
import { OrderDTO } from "@/types/order";
import { QrMatrix } from "./QrMatrix";
import { OrderReviewPanel, ReviewSubmitResponse } from "./OrderReviewPanel";
import { OrderTrackerBar } from "./OrderTrackerBar";
import { UniversityLogo } from "./UniversityLogo";

interface CouponViewProps {
  order: OrderDTO;
  onBack?: () => void;
  onViewOrders: () => void;
  onOrderMore: () => void;
  onReviewSubmitted?: (result: ReviewSubmitResponse) => void;
  onOrderUpdated?: (order: OrderDTO) => void;
}

export function CouponView({
  order: initialOrder,
  onBack,
  onViewOrders,
  onOrderMore,
  onReviewSubmitted,
  onOrderUpdated,
}: CouponViewProps) {
  const [order, setOrder] = useState<OrderDTO>(initialOrder);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    setOrder(initialOrder);
  }, [initialOrder]);

  useEffect(() => {
    const isActive =
      order.status === "PENDING" ||
      order.status === "PREPARING" ||
      order.status === "READY" ||
      order.status === "SERVED";
    if (!isActive) return;

    const timer = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(order.id)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (data?.order) {
          setOrder(data.order);
          onOrderUpdated?.(data.order);
        }
      } catch {
        // ignore transient poll errors
      }
    }, 8000);

    return () => clearInterval(timer);
  }, [order.id, order.status, onOrderUpdated]);

  async function handleRefreshStatus() {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.order) {
          setOrder(data.order);
          onOrderUpdated?.(data.order);
        }
      }
    } finally {
      setRefreshing(false);
    }
  }

  const shortNumber = order.orderNumber.replace("ORD-", "#");
  const itemsSummary = order.items
    .map((item) => `${item.menuItem?.name || "Item"} × ${item.quantity}`)
    .join(", ");

  const formattedDate = `${formatOrderDateTime(order.createdAt)} IST`;

  const statusHeadline =
    order.status === "READY"
      ? "Ready for Pickup!"
      : order.status === "SERVED" || order.status === "COMPLETED"
      ? "Order Completed!"
      : order.status === "CANCELLED"
      ? "Order Cancelled"
      : "Order Confirmed!";

  return (
    <div className="min-h-dvh bg-[#131629] px-3 py-3 sm:px-4 sm:py-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      <div className="mx-auto w-full max-w-md">
        {onBack && (
          <div className="mb-4 flex items-center justify-between">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={handleRefreshStatus}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-[#FF8749]" : ""}`}
              />
              <span>Live Status</span>
            </button>
          </div>
        )}
        <div className="mb-5 text-center text-white">
          <h1 className="text-2xl sm:text-3xl font-extrabold">
            {statusHeadline}
          </h1>
          <p className="mt-1.5 text-xs sm:text-sm text-slate-400">
            {order.status === "CANCELLED"
              ? "This order has been cancelled."
              : "Show this coupon at the counter to collect your food"}
          </p>
        </div>

        {/* Live Swiggy/Zomato-style order progress bar */}
        <div className="mb-5 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
          <OrderTrackerBar
            status={order.status}
            orderType={order.orderType}
            paymentStatus={order.paymentStatus}
            dark
          />
          <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-300">
            <Calendar className="h-3.5 w-3.5 text-[#FF8749]" />
            <span>Placed on {formattedDate}</span>
          </p>
        </div>

        {/* Digital Coupon Card matching screenshot */}
        <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">
          {/* Orange Ticket Header */}
          <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-[#F96D2F] to-[#FF8749] px-6 py-5 text-white">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-white/85">
                CanteenX • Digital Coupon
              </p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
                Order {shortNumber}
              </h2>
              <p className="mt-0.5 text-xs font-medium text-white/90">
                📍 {order.branch?.name || "Cafetaria I"}
              </p>
            </div>
            <UniversityLogo variant="emblem" surface="dark" />
          </div>

          {/* QR Matrix */}
          <div className="flex flex-col items-center justify-center border-b border-dashed border-slate-200 px-6 py-6">
            <QrMatrix
              seedText={order.couponToken || order.orderNumber}
              ariaLabel={`QR coupon for ${order.couponToken || order.orderNumber}`}
            />
            <span className="mt-2 font-mono text-[11px] font-semibold tracking-wider text-slate-400">
              {order.couponToken || order.orderNumber}
            </span>
          </div>

          {/* Coupon Metadata Rows */}
          <div className="space-y-2.5 px-6 py-5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wide text-slate-400">
                Customer ID
              </span>
              <span className="font-mono font-bold text-[#141728]">
                {order.customer?.studentOrStaffId || "CX-GUEST"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wide text-slate-400">
                Order ID
              </span>
              <span className="font-mono font-bold text-[#141728]">
                {order.orderNumber}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wide text-slate-400">
                Customer
              </span>
              <span className="font-bold text-[#141728]">
                {order.customer?.name || "Campus User"}
              </span>
            </div>
            <div className="flex items-start justify-between gap-4">
              <span className="font-semibold uppercase tracking-wide text-slate-400 shrink-0">
                Items
              </span>
              <span className="text-right font-bold text-[#141728]">
                {itemsSummary}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wide text-slate-400">
                Dining Option
              </span>
              <span className="font-bold text-[#141728]">
                {order.orderType === "DINE_IN"
                  ? order.table
                    ? `Dine-In • ${order.table.label || `Table ${order.table.tableNumber}`}`
                    : "Dine-In"
                  : "Counter Pickup"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wide text-slate-400">
                Payment Via
              </span>
              <span className="font-bold text-[#141728]">
                {order.paymentMethod === "CASH"
                  ? "Cash at Counter"
                  : order.paymentTransaction?.upiApp
                  ? `${order.paymentTransaction.upiApp} UPI`
                  : order.paymentMethod || "UPI"}
              </span>
            </div>
            {order.paymentTransaction?.transactionRef && (
              <div className="flex items-center justify-between">
                <span className="font-semibold uppercase tracking-wide text-slate-400">
                  UTR / Txn Ref
                </span>
                <span className="font-mono font-bold text-slate-700">
                  {order.paymentTransaction.transactionRef}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wide text-slate-400">
                Date & Time
              </span>
              <span className="font-bold text-[#141728]">{formattedDate}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wide text-slate-400">
                Status
              </span>
              {order.paymentStatus === "PAID" ? (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-600">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Paid & Confirmed
                </span>
              ) : order.paymentStatus === "REFUNDED" ? (
                <span className="inline-flex items-center gap-1 font-bold text-sky-600">
                  Refunded
                </span>
              ) : order.paymentMethod === "UPI" ? (
                <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                  UTR Submitted • Counter Verifying
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                  Pay Cash at Counter
                </span>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {order.paymentStatus === "PAID"
                    ? "Total Paid"
                    : order.paymentStatus === "REFUNDED"
                    ? "Refunded Amount"
                    : order.paymentMethod === "UPI"
                    ? "UPI Amount (Verifying)"
                    : "Cash Due at Counter"}
                </p>
                <p className="text-xl font-extrabold text-[#F96D2F]">
                  ₹{order.totalAmount}
                </p>
              </div>
              {order.paymentStatus === "PAID" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-600">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  PAID
                </span>
              ) : order.paymentStatus === "REFUNDED" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-extrabold text-sky-700 ring-1 ring-sky-200">
                  REFUNDED
                </span>
              ) : order.paymentMethod === "UPI" ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-700 ring-1 ring-amber-200">
                  VERIFY UTR
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-700 ring-1 ring-amber-200">
                  CASH DUE
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Button
            variant="navy"
            size="lg"
            onClick={onViewOrders}
            className="border border-white/15 bg-white/10 hover:bg-white/20"
          >
            <ClipboardList className="h-4 w-4" />
            <span>View Orders</span>
          </Button>
          <Button size="lg" onClick={onOrderMore}>
            <ShoppingBag className="h-4 w-4" />
            <span>Order More</span>
          </Button>
        </div>

        {/* Real Post-Order Rating & Feedback Section */}
        <div className="mt-6">
          <OrderReviewPanel order={order} onSubmitted={onReviewSubmitted} />
        </div>
      </div>
    </div>
  );
}
