"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  IndianRupee,
  Minus,
  Plus,
  Printer,
  ReceiptIndianRupee,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  Ticket,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatCard } from "@/components/dashboard/StatCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { fetchAuthSession } from "@/lib/clientCache";
import { formatUpiMethodLabel } from "@/lib/upiLinks";
import { BranchDTO, MenuItemDTO } from "@/types/menu";
import { OrderDTO, OrderType, PaymentMethod } from "@/types/order";
import { TableDTO } from "@/types/table";
import { SessionUser } from "@/types/user";

function formatIST(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function csvCell(val: string | number | null | undefined) {
  const s = String(val ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export default function BillingPage() {
  const [paidRevenue, setPaidRevenue] = useState(0);
  const [pendingAmount, setPendingAmount] = useState(0);
  const [refundedAmount, setRefundedAmount] = useState(0);
  const [upiRevenue, setUpiRevenue] = useState(0);
  const [cashRevenue, setCashRevenue] = useState(0);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [user, setUser] = useState<SessionUser | null>(null);

  const [filter, setFilter] = useState<"ALL" | "PAID" | "UNPAID" | "REFUNDED">(
    "ALL"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [branchFilter, setBranchFilter] = useState("ALL");
  const [refreshing, setRefreshing] = useState(false);

  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>("CASH");
  const [receiptOrder, setReceiptOrder] = useState<OrderDTO | null>(null);

  // Counter POS state
  const [posOpen, setPosOpen] = useState(false);
  const [posLoading, setPosLoading] = useState(false);
  const [posSubmitting, setPosSubmitting] = useState(false);
  const [posError, setPosError] = useState<string | null>(null);
  const [posBranch, setPosBranch] = useState<BranchDTO | null>(null);
  const [posMenu, setPosMenu] = useState<MenuItemDTO[]>([]);
  const [posTables, setPosTables] = useState<TableDTO[]>([]);
  const [posSearch, setPosSearch] = useState("");
  const [posCart, setPosCart] = useState<Record<string, number>>({});
  const [posOrderType, setPosOrderType] = useState<OrderType>("TAKEAWAY");
  const [posTableId, setPosTableId] = useState("");
  const [posCustomerName, setPosCustomerName] = useState("");
  const [posNotes, setPosNotes] = useState("");
  const [posPaymentMethod, setPosPaymentMethod] =
    useState<PaymentMethod>("CASH");
  const [posCollectNow, setPosCollectNow] = useState(true);
  const pollInflightRef = useRef(false);

  const loadBilling = useCallback(async (showSpinner = false) => {
    if (!showSpinner && pollInflightRef.current) return;
    pollInflightRef.current = true;
    if (showSpinner) setRefreshing(true);
    try {
      const res = await fetch("/api/billing", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setPaidRevenue(data.paidRevenue ?? 0);
      setPendingAmount(data.pendingAmount ?? 0);
      setRefundedAmount(data.refundedAmount ?? 0);
      setUpiRevenue(data.upiRevenue ?? 0);
      setCashRevenue(data.cashRevenue ?? 0);
      setOrders(data.orders ?? []);
    } finally {
      pollInflightRef.current = false;
      if (showSpinner) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAuthSession().then((d) => {
      if (d?.authenticated && d?.user) setUser(d.user);
    });

    loadBilling();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") loadBilling();
    }, 12_000);
    return () => clearInterval(interval);
  }, [loadBilling]);

  const isManager =
    user?.role === "CANTEEN_MANAGER" ||
    user?.accountType === "CANTEEN_MANAGER";
  const isStaff =
    isManager ||
    user?.role === "CAFETERIA_STAFF" ||
    user?.accountType === "CAFETERIA_STAFF";

  const branchOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of orders) {
      if (o.branch?.id && o.branch?.name) {
        map.set(o.branch.id, o.branch.name);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [orders]);

  const branchScopedOrders = useMemo(() => {
    if (isStaff || branchFilter === "ALL") return orders;
    return orders.filter((o) => o.branch?.id === branchFilter);
  }, [orders, branchFilter, isStaff]);

  const counts = useMemo(() => {
    let paid = 0;
    let unpaid = 0;
    let refunded = 0;
    for (const o of branchScopedOrders) {
      if (o.paymentStatus === "PAID") paid += 1;
      else if (o.paymentStatus === "REFUNDED") refunded += 1;
      else if (o.paymentStatus === "UNPAID" && o.status !== "CANCELLED") {
        unpaid += 1;
      }
    }
    return {
      all: branchScopedOrders.length,
      paid,
      unpaid,
      refunded,
    };
  }, [branchScopedOrders]);

  const visibleOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return branchScopedOrders.filter((o) => {
      if (filter === "PAID" && o.paymentStatus !== "PAID") return false;
      if (filter === "REFUNDED" && o.paymentStatus !== "REFUNDED") return false;
      if (
        filter === "UNPAID" &&
        !(o.paymentStatus === "UNPAID" && o.status !== "CANCELLED")
      ) {
        return false;
      }
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        (o.couponToken || "").toLowerCase().includes(q) ||
        (o.customer?.name || "").toLowerCase().includes(q) ||
        (o.customer?.studentOrStaffId || "").toLowerCase().includes(q) ||
        (o.paymentTransaction?.transactionRef || "")
          .toLowerCase()
          .includes(q) ||
        (o.notes || "").toLowerCase().includes(q) ||
        o.items.some((i) => i.menuItem?.name.toLowerCase().includes(q))
      );
    });
  }, [branchScopedOrders, filter, searchQuery]);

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

  async function openPosModal() {
    if (!isStaff || !user?.branchId) return;
    setPosOpen(true);
    setPosError(null);
    setPosCart({});
    setPosSearch("");
    setPosCustomerName("");
    setPosNotes("");
    setPosTableId("");
    setPosOrderType("TAKEAWAY");
    setPosPaymentMethod("CASH");
    setPosCollectNow(true);
    setPosLoading(true);

    try {
      const [menuRes, tablesRes, branchesRes] = await Promise.all([
        fetch(`/api/menu?branchId=${encodeURIComponent(user.branchId)}`, {
          cache: "no-store",
        }),
        fetch("/api/tables", { cache: "no-store" }),
        fetch("/api/branches", { cache: "no-store" }),
      ]);

      if (menuRes.ok) {
        const mData = await menuRes.json();
        setPosMenu(
          ((mData.items ?? []) as MenuItemDTO[]).filter((m) => m.isAvailable)
        );
      }
      if (tablesRes.ok) {
        const tData = await tablesRes.json();
        setPosTables(tData.tables ?? []);
      }
      if (branchesRes.ok) {
        const bData = await branchesRes.json();
        const found = ((bData.branches ?? []) as BranchDTO[]).find(
          (b) => b.id === user.branchId
        );
        if (found) {
          setPosBranch(found);
          if (!found.acceptTakeaway && found.acceptDineIn) {
            setPosOrderType("DINE_IN");
          }
        }
      }
    } catch {
      setPosError("Unable to load canteen menu and tables.");
    } finally {
      setPosLoading(false);
    }
  }

  const filteredPosMenu = useMemo(() => {
    const q = posSearch.trim().toLowerCase();
    if (!q) return posMenu;
    return posMenu.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
    );
  }, [posMenu, posSearch]);

  const posTotals = useMemo(() => {
    const map = new Map(posMenu.map((m) => [m.id, m]));
    let subtotal = 0;
    let itemCount = 0;
    for (const [id, qty] of Object.entries(posCart)) {
      if (qty <= 0) continue;
      const item = map.get(id);
      if (!item) continue;
      subtotal += item.price * qty;
      itemCount += qty;
    }
    const gstPercent = Math.max(0, posBranch?.gstPercent ?? 5);
    const packaging =
      posOrderType === "TAKEAWAY" && itemCount > 0
        ? Math.round(Math.max(0, posBranch?.packagingCharge ?? 0))
        : 0;
    const tax = Math.round((subtotal * gstPercent) / 100);
    const total = subtotal + tax + packaging;
    return { subtotal, tax, gstPercent, packaging, total, itemCount };
  }, [posCart, posMenu, posBranch, posOrderType]);

  function adjustPosItem(menuItemId: string, delta: number) {
    setPosCart((prev) => {
      const nextQty = (prev[menuItemId] ?? 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[menuItemId];
        return copy;
      }
      return { ...prev, [menuItemId]: nextQty };
    });
  }

  async function handleCreatePosOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!isStaff || posTotals.itemCount === 0) return;
    setPosError(null);
    setPosSubmitting(true);

    try {
      const items = Object.entries(posCart)
        .filter(([, q]) => q > 0)
        .map(([menuItemId, quantity]) => ({ menuItemId, quantity }));

      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderType: posOrderType,
          tableId:
            posOrderType === "DINE_IN" && posTableId ? posTableId : undefined,
          paymentMethod: posPaymentMethod,
          collectNow: posCollectNow,
          customerName: posCustomerName.trim() || undefined,
          notes: posNotes.trim() || undefined,
          items,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPosError(data.error || "Unable to create POS bill.");
        return;
      }
      setPosOpen(false);
      await loadBilling();
      if (data.order) {
        setReceiptOrder(data.order);
      }
    } catch {
      setPosError("Network error while creating POS bill.");
    } finally {
      setPosSubmitting(false);
    }
  }

  function exportBillingCsv() {
    const header = [
      "Order Number",
      "Pass Token",
      "Date (IST)",
      "Branch",
      "Customer",
      "Order Type",
      "Table",
      "Method",
      "UPI App",
      "Transaction Ref",
      "Subtotal",
      "GST",
      "Total Amount",
      "Payment Status",
      "Order Status",
    ];
    const rows = visibleOrders.map((o) => [
      csvCell(o.orderNumber),
      csvCell(o.couponToken || ""),
      csvCell(formatIST(o.createdAt)),
      csvCell(o.branch?.name || "Campus Canteen"),
      csvCell(o.customer?.name || o.notes || "Walk-In Guest"),
      csvCell(o.orderType),
      csvCell(
        o.table ? o.table.label || `Table ${o.table.tableNumber}` : "-"
      ),
      csvCell(o.paymentMethod || ""),
      csvCell(o.paymentTransaction?.upiApp || ""),
      csvCell(o.paymentTransaction?.transactionRef || ""),
      csvCell(o.subtotal),
      csvCell(o.tax),
      csvCell(o.totalAmount),
      csvCell(o.paymentStatus),
      csvCell(o.status),
    ]);
    const csv = "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = (user?.branchName || "campus")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    a.href = url;
    a.download = `billing-${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const displayCollected = useMemo(() => {
    if (isStaff || branchFilter === "ALL") return paidRevenue;
    return branchScopedOrders
      .filter((o) => o.paymentStatus === "PAID")
      .reduce((s, o) => s + o.totalAmount, 0);
  }, [isStaff, branchFilter, paidRevenue, branchScopedOrders]);

  const displayPending = useMemo(() => {
    if (isStaff || branchFilter === "ALL") return pendingAmount;
    return branchScopedOrders
      .filter((o) => o.paymentStatus === "UNPAID" && o.status !== "CANCELLED")
      .reduce((s, o) => s + o.totalAmount, 0);
  }, [isStaff, branchFilter, pendingAmount, branchScopedOrders]);

  const displayRefunded = useMemo(() => {
    if (isStaff || branchFilter === "ALL") return refundedAmount;
    return branchScopedOrders
      .filter((o) => o.paymentStatus === "REFUNDED")
      .reduce((s, o) => s + o.totalAmount, 0);
  }, [isStaff, branchFilter, refundedAmount, branchScopedOrders]);

  const displayUpi = useMemo(() => {
    if (isStaff || branchFilter === "ALL") return upiRevenue;
    return branchScopedOrders
      .filter((o) => o.paymentStatus === "PAID" && o.paymentMethod === "UPI")
      .reduce((s, o) => s + o.totalAmount, 0);
  }, [isStaff, branchFilter, upiRevenue, branchScopedOrders]);

  const displayCash = useMemo(() => {
    if (isStaff || branchFilter === "ALL") return cashRevenue;
    return branchScopedOrders
      .filter((o) => o.paymentStatus === "PAID" && o.paymentMethod !== "UPI")
      .reduce((s, o) => s + o.totalAmount, 0);
  }, [isStaff, branchFilter, cashRevenue, branchScopedOrders]);

  return (
    <DashboardLayout
      title="Billing & POS"
      subtitle={
        isStaff && user?.branchName
          ? `Counter POS, digital UPI coupons & invoices exclusively for ${user.branchName}`
          : "Paid digital coupons and campus canteen invoices"
      }
    >
      <div className={`space-y-5 ${receiptOrder ? "print:hidden" : ""}`}>
        {isStaff && user?.branchName && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900">
              <Store className="h-4 w-4 text-emerald-600" />
              <span>Counter POS: {user.branchName}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadBilling(true)}
                disabled={refreshing}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
                <span>Live Sync</span>
              </Button>
              <Button variant="outline" size="sm" onClick={exportBillingCsv}>
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </Button>
              <Button size="sm" onClick={openPosModal}>
                <ShoppingBag className="h-3.5 w-3.5" />
                <span>New POS Bill</span>
              </Button>
            </div>
          </div>
        )}

        {!isStaff && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadBilling(true)}
              disabled={refreshing}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
              />
              <span>Live Sync</span>
            </Button>
            <Button variant="outline" size="sm" onClick={exportBillingCsv}>
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            title="Collected Revenue"
            value={`₹${Math.round(displayCollected).toLocaleString("en-IN")}`}
            subtitle={`UPI ₹${Math.round(displayUpi).toLocaleString("en-IN")} • Counter ₹${Math.round(displayCash).toLocaleString("en-IN")}`}
            icon={<IndianRupee className="h-5 w-5" />}
          />
          <StatCard
            title="Pending Settlements"
            value={`₹${Math.round(displayPending).toLocaleString("en-IN")}`}
            subtitle={`${counts.unpaid} unpaid ${counts.unpaid === 1 ? "invoice" : "invoices"}`}
            icon={<ReceiptIndianRupee className="h-5 w-5" />}
            accentBg="bg-amber-50 text-amber-600"
          />
          <StatCard
            title="Refunded"
            value={`₹${Math.round(displayRefunded).toLocaleString("en-IN")}`}
            subtitle={`${counts.refunded} cancelled paid orders`}
            icon={<RotateCcw className="h-5 w-5" />}
            accentBg="bg-sky-50 text-sky-600"
          />
          <StatCard
            title="Total Invoices"
            value={counts.all}
            subtitle={`${counts.paid} settled bills`}
            icon={<Ticket className="h-5 w-5" />}
            accentBg="bg-emerald-50 text-emerald-600"
          />
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "ALL", label: `All (${counts.all})` },
                { id: "PAID", label: `Paid (${counts.paid})` },
                { id: "UNPAID", label: `Unpaid (${counts.unpaid})` },
                { id: "REFUNDED", label: `Refunded (${counts.refunded})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  filter === tab.id
                    ? "bg-[#F96D2F] text-white shadow-xs"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <div className="relative min-w-[220px] flex-1 sm:flex-initial">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order #, pass, guest, UTR..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs font-medium text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#F96D2F]"
              />
            </div>

            {!isStaff && branchOptions.length > 1 && (
              <div className="w-[165px]">
                <Select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="h-9 text-xs"
                >
                  <option value="ALL">All Canteens</option>
                  {branchOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-500">Settle via:</span>
              <div className="w-[105px]">
                <Select
                  value={settleMethod}
                  onChange={(e) =>
                    setSettleMethod(e.target.value as PaymentMethod)
                  }
                  className="h-9 text-xs"
                >
                  <option value="CASH">CASH</option>
                  <option value="UPI">UPI</option>
                  <option value="CARD">CARD</option>
                </Select>
              </div>
            </div>
          </div>
        </div>

        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Invoice / Order</th>
                  <th className="px-4 py-3">Customer &amp; Type</th>
                  {!isStaff && <th className="px-4 py-3">Branch</th>}
                  <th className="px-4 py-3">Method &amp; Ref</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={isStaff ? 6 : 7}
                      className="px-4 py-8 text-center text-xs text-slate-400"
                    >
                      No invoices match the current filter.
                    </td>
                  </tr>
                ) : (
                  visibleOrders.map((order) => {
                    const isCancelled = order.status === "CANCELLED";
                    const canCollect =
                      order.paymentStatus === "UNPAID" && !isCancelled;

                    return (
                      <tr key={order.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 align-top">
                          <p className="font-mono text-xs font-extrabold text-[#141728]">
                            {order.orderNumber}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                            <span>{formatIST(order.createdAt)}</span>
                            {order.couponToken && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                                {order.couponToken}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top text-xs">
                          <p className="font-semibold text-[#141728]">
                            {order.customer?.name || "Walk-In Guest"}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {order.orderType === "DINE_IN"
                              ? order.table
                                ? `Dine-In • ${order.table.label || `Table ${order.table.tableNumber}`}`
                                : "Dine-In"
                              : "Counter Pickup"}
                            {order.customer?.studentOrStaffId
                              ? ` • ${order.customer.studentOrStaffId}`
                              : ""}
                          </p>
                        </td>
                        {!isStaff && (
                          <td className="px-4 py-3 align-top text-xs text-slate-500">
                            {order.branch?.name || "Campus Canteen"}
                          </td>
                        )}
                        <td className="px-4 py-3 align-top text-xs font-semibold">
                          <div>
                            <span className="text-[#141728]">
                              {order.paymentMethod === "UPI" ||
                              order.paymentTransaction?.upiApp
                                ? formatUpiMethodLabel(
                                    order.paymentTransaction?.upiApp,
                                    order.paymentMethod
                                  )
                                : order.paymentMethod || "UPI"}
                            </span>
                            {order.paymentTransaction?.transactionRef && (
                              <p className="font-mono text-[10px] font-medium text-slate-400">
                                {order.paymentTransaction.transactionRef}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 align-top text-sm font-extrabold text-[#F96D2F]">
                          ₹{order.totalAmount}
                        </td>
                        <td className="px-4 py-3 align-top">
                          <Badge
                            variant={
                              order.paymentStatus === "PAID"
                                ? "success"
                                : order.paymentStatus === "REFUNDED"
                                ? "info"
                                : isCancelled
                                ? "danger"
                                : "warning"
                            }
                          >
                            {isCancelled && order.paymentStatus === "UNPAID"
                              ? "CANCELLED"
                              : order.paymentStatus}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 align-top text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canCollect ? (
                              <Button
                                size="sm"
                                isLoading={settlingId === order.id}
                                onClick={() => handleSettle(order.id)}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Collect ₹{order.totalAmount}</span>
                              </Button>
                            ) : (
                              <span
                                className={`text-[11px] font-semibold ${
                                  order.paymentStatus === "PAID"
                                    ? "text-emerald-600"
                                    : order.paymentStatus === "REFUNDED"
                                    ? "text-sky-600"
                                    : "text-slate-400"
                                }`}
                              >
                                {order.paymentStatus === "PAID"
                                  ? "Settled"
                                  : order.paymentStatus === "REFUNDED"
                                  ? "Refunded"
                                  : "Void"}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => setReceiptOrder(order)}
                              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 transition hover:bg-slate-50"
                              title="View & print receipt"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>Receipt</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* Walk-In Counter POS Modal */}
      <Modal
        open={posOpen}
        onClose={() => setPosOpen(false)}
        title={`New Counter POS Bill • ${user?.branchName || "Canteen"}`}
        className="max-w-3xl"
      >
        {posLoading ? (
          <div className="py-10 text-center text-xs font-semibold text-slate-500">
            Loading canteen menu &amp; tables...
          </div>
        ) : (
          <form onSubmit={handleCreatePosOrder} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
              <div className="space-y-3 md:col-span-7">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={posSearch}
                    onChange={(e) => setPosSearch(e.target.value)}
                    placeholder="Filter available dishes..."
                    className="h-9 w-full rounded-xl border border-slate-200 pl-8 pr-3 text-xs outline-none focus:border-[#F96D2F]"
                  />
                </div>

                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {filteredPosMenu.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-400">
                      No available dishes found for this canteen.
                    </p>
                  ) : (
                    filteredPosMenu.map((item) => {
                      const qty = posCart[item.id] ?? 0;
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0 pr-2">
                            <p className="truncate font-bold text-[#141728]">
                              {item.name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {item.category} •{" "}
                              <span className="font-bold text-[#F96D2F]">
                                ₹{item.price}
                              </span>
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {qty > 0 ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => adjustPosItem(item.id, -1)}
                                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="w-5 text-center font-extrabold text-[#141728]">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => adjustPosItem(item.id, 1)}
                                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-[#F96D2F] text-white hover:bg-[#e55a1e]"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => adjustPosItem(item.id, 1)}
                                className="cursor-pointer rounded-lg border border-[#F96D2F]/30 bg-[#FFF1EA] px-2.5 py-1 text-[11px] font-bold text-[#F96D2F] hover:bg-[#ffe5d6]"
                              >
                                + Add
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 md:col-span-5">
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-white p-1 border border-slate-200">
                  <button
                    type="button"
                    disabled={posBranch?.acceptTakeaway === false}
                    onClick={() => {
                      setPosOrderType("TAKEAWAY");
                      setPosTableId("");
                    }}
                    className={`cursor-pointer rounded-lg py-1.5 text-xs font-bold transition ${
                      posOrderType === "TAKEAWAY"
                        ? "bg-[#141728] text-white"
                        : "text-slate-600"
                    } disabled:opacity-40`}
                  >
                    Counter Pickup
                  </button>
                  <button
                    type="button"
                    disabled={posBranch?.acceptDineIn === false}
                    onClick={() => setPosOrderType("DINE_IN")}
                    className={`cursor-pointer rounded-lg py-1.5 text-xs font-bold transition ${
                      posOrderType === "DINE_IN"
                        ? "bg-[#141728] text-white"
                        : "text-slate-600"
                    } disabled:opacity-40`}
                  >
                    Dine-In
                  </button>
                </div>

                {posOrderType === "DINE_IN" && (
                  <Select
                    label="Assign Table (Optional)"
                    value={posTableId}
                    onChange={(e) => setPosTableId(e.target.value)}
                    className="h-9 bg-white text-xs"
                  >
                    <option value="">General Dine-In Queue</option>
                    {posTables.map((t) => (
                      <option
                        key={t.id}
                        value={t.id}
                        disabled={t.status !== "AVAILABLE"}
                      >
                        {t.label || `Table ${t.tableNumber}`} ({t.capacity}s)
                        {t.status !== "AVAILABLE" ? ` — ${t.status}` : ""}
                      </option>
                    ))}
                  </Select>
                )}

                <Input
                  label="Walk-In Guest Name (Optional)"
                  value={posCustomerName}
                  onChange={(e) => setPosCustomerName(e.target.value)}
                  placeholder="e.g. Walk-in Student / Roll No."
                />

                <div className="grid grid-cols-2 gap-2">
                  <Select
                    label="Method"
                    value={posPaymentMethod}
                    onChange={(e) =>
                      setPosPaymentMethod(e.target.value as PaymentMethod)
                    }
                    className="h-9 bg-white text-xs"
                  >
                    <option value="CASH">CASH</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">CARD</option>
                  </Select>

                  <Select
                    label="Payment"
                    value={posCollectNow ? "PAID" : "UNPAID"}
                    onChange={(e) =>
                      setPosCollectNow(e.target.value === "PAID")
                    }
                    className="h-9 bg-white text-xs"
                  >
                    <option value="PAID">Collected Now</option>
                    <option value="UNPAID">Pay Later (Due)</option>
                  </Select>
                </div>

                <Input
                  label="Kitchen Notes (Optional)"
                  value={posNotes}
                  onChange={(e) => setPosNotes(e.target.value)}
                  placeholder="Extra spicy, parcel, etc."
                />

                <div className="space-y-1 border-t border-slate-200 pt-2.5 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Items ({posTotals.itemCount})</span>
                    <span>₹{posTotals.subtotal}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>GST ({posTotals.gstPercent}%)</span>
                    <span>₹{posTotals.tax}</span>
                  </div>
                  {posTotals.packaging > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Packaging</span>
                      <span>₹{posTotals.packaging}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-1.5 text-sm font-extrabold text-[#141728]">
                    <span>Bill Total</span>
                    <span className="text-[#F96D2F]">₹{posTotals.total}</span>
                  </div>
                </div>

                {posError && (
                  <p className="text-xs font-semibold text-rose-600">
                    {posError}
                  </p>
                )}

                <Button
                  type="submit"
                  isLoading={posSubmitting}
                  disabled={posTotals.itemCount === 0}
                  className="w-full"
                >
                  {posCollectNow
                    ? `Generate Paid Bill • ₹${posTotals.total}`
                    : `Create Cash-Due Ticket • ₹${posTotals.total}`}
                </Button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable Invoice & Token Receipt Modal */}
      <Modal
        open={Boolean(receiptOrder)}
        onClose={() => setReceiptOrder(null)}
        title={`Invoice ${receiptOrder?.orderNumber || ""}`}
      >
        {receiptOrder && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 space-y-3">
              <div className="text-center border-b border-dashed border-slate-300 pb-3">
                <p className="text-sm font-extrabold text-[#141728]">
                  {receiptOrder.branch?.name || "CanteenX Campus"}
                </p>
                {receiptOrder.branch?.location && (
                  <p className="text-[11px] text-slate-500">
                    {receiptOrder.branch.location}
                  </p>
                )}
                <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#141728] px-3 py-1 font-mono text-xs font-extrabold text-white">
                  <Ticket className="h-3.5 w-3.5 text-[#F96D2F]" />
                  <span>
                    PASS: {receiptOrder.couponToken || receiptOrder.orderNumber}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-y-1 text-[11px] text-slate-600">
                <span>
                  Order: <strong>{receiptOrder.orderNumber}</strong>
                </span>
                <span className="text-right">{formatIST(receiptOrder.createdAt)}</span>
                <span>
                  Customer:{" "}
                  <strong>{receiptOrder.customer?.name || "Walk-In Guest"}</strong>
                </span>
                <span className="text-right">
                  {receiptOrder.orderType === "DINE_IN"
                    ? receiptOrder.table
                      ? receiptOrder.table.label ||
                        `Table ${receiptOrder.table.tableNumber}`
                      : "Dine-In"
                    : "Counter Pickup"}
                </span>
              </div>

              <div className="border-t border-dashed border-slate-300 pt-2.5 space-y-1.5">
                {receiptOrder.items.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-[#141728] font-medium">
                      {it.menuItem?.name || "Item"} × {it.quantity}
                    </span>
                    <span className="font-semibold text-[#141728]">
                      ₹{it.totalPrice}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-dashed border-slate-300 pt-2.5 space-y-1 text-[11px]">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>₹{receiptOrder.subtotal}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST</span>
                  <span>₹{receiptOrder.tax}</span>
                </div>
                {receiptOrder.totalAmount >
                  receiptOrder.subtotal + receiptOrder.tax && (
                  <div className="flex justify-between text-slate-600">
                    <span>Packaging Fee</span>
                    <span>
                      ₹
                      {Math.round(
                        receiptOrder.totalAmount -
                          receiptOrder.subtotal -
                          receiptOrder.tax
                      )}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-1 text-sm font-extrabold text-[#141728]">
                  <span>Total</span>
                  <span className="text-[#F96D2F]">
                    ₹{receiptOrder.totalAmount}
                  </span>
                </div>
              </div>

              <div className="border-t border-dashed border-slate-300 pt-2 flex items-center justify-between text-[11px]">
                <span className="text-slate-600">
                  Method:{" "}
                  <strong>
                    {receiptOrder.paymentMethod === "UPI" ||
                    receiptOrder.paymentTransaction?.upiApp
                      ? formatUpiMethodLabel(
                          receiptOrder.paymentTransaction?.upiApp,
                          receiptOrder.paymentMethod
                        )
                      : receiptOrder.paymentMethod || "UPI"}
                  </strong>
                </span>
                <span
                  className={`font-extrabold ${
                    receiptOrder.paymentStatus === "PAID"
                      ? "text-emerald-700"
                      : receiptOrder.paymentStatus === "REFUNDED"
                      ? "text-sky-700"
                      : "text-amber-700"
                  }`}
                >
                  {receiptOrder.paymentStatus}
                </span>
              </div>

              {receiptOrder.paymentTransaction?.transactionRef && (
                <p className="text-center font-mono text-[10px] text-slate-400">
                  Ref: {receiptOrder.paymentTransaction.transactionRef}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 print:hidden">
              <Button variant="outline" onClick={() => setReceiptOrder(null)}>
                Close
              </Button>
              <Button onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                <span>Print Receipt</span>
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
