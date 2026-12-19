"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClipboardList, RefreshCw, Search } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { OrderCard } from "@/components/orders/OrderCard";
import { OrderTable } from "@/components/orders/OrderTable";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Select";
import { fetchAuthSession } from "@/lib/clientCache";
import { OrderDTO, OrderStatus } from "@/types/order";
import { SessionUser } from "@/types/user";

const STATUS_TABS: Array<{ value: "ALL" | OrderStatus; label: string }> = [
  { value: "ALL", label: "All Orders" },
  { value: "PREPARING", label: "Preparing" },
  { value: "READY", label: "Ready" },
  { value: "SERVED", label: "Served" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [statusFilter, setStatusFilter] = useState<"ALL" | OrderStatus>("ALL");
  const [branchFilter, setBranchFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const pollInflightRef = useRef(false);

  const loadOrders = useCallback(async (showSpinner = false) => {
    if (!showSpinner && pollInflightRef.current) return;
    pollInflightRef.current = true;
    if (showSpinner) setRefreshing(true);
    try {
      const res = await fetch("/api/orders", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders ?? []);
      }
    } finally {
      pollInflightRef.current = false;
      if (showSpinner) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAuthSession().then((d) => {
      if (d?.authenticated && d?.user) setUser(d.user);
    });

    loadOrders();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") loadOrders(false);
    }, 8000);
    const onVisible = () => {
      if (document.visibilityState === "visible") loadOrders(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadOrders]);

  async function handleStatusChange(orderId: string, status: OrderStatus) {
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: orderId, status }),
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to update order status."));
        return;
      }
      clearActionError();
      loadOrders();
    } catch {
      reportActionError("Network error while updating order status.");
    }
  }

  async function handleCollectCash(orderId: string) {
    setSettlingId(orderId);
    try {
      const res = await fetch("/api/billing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, paymentMethod: "CASH" }),
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to settle cash payment."));
        return;
      }
      clearActionError();
      await loadOrders();
    } catch {
      reportActionError("Network error while settling cash payment.");
    } finally {
      setSettlingId(null);
    }
  }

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

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
      if (!isStaff && branchFilter !== "ALL" && o.branch?.id !== branchFilter) {
        return false;
      }
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        (o.couponToken || "").toLowerCase().includes(q) ||
        (o.customer?.name || "").toLowerCase().includes(q) ||
        o.items.some((i) =>
          (i.menuItem?.name || "").toLowerCase().includes(q)
        )
      );
    });
  }, [orders, statusFilter, branchFilter, isStaff, searchQuery]);

  return (
    <DashboardLayout
      title={isStaff ? "Live Orders" : "Orders Overview"}
      subtitle={
        isStaff && user?.branchName
          ? `Real-time orders & kitchen status exclusively for ${user.branchName}`
          : "Track and update kitchen preparation and pickup status"
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap gap-2">
            {STATUS_TABS.map((tab) => {
              const count =
                tab.value === "ALL"
                  ? orders.length
                  : orders.filter((o) => o.status === tab.value).length;
              const active = statusFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setStatusFilter(tab.value)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? "bg-[#F96D2F] text-white shadow-xs"
                      : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ORD #, pass, customer..."
                className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs font-medium text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#F96D2F]"
              />
            </div>

            {!isStaff && branchOptions.length > 1 && (
              <div className="w-48">
                <Select
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  className="h-9 text-xs font-bold"
                >
                  <option value="ALL">All Branches</option>
                  {branchOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <button
              type="button"
              onClick={() => loadOrders(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-[#F96D2F]" : ""}`}
              />
              <span>Live Sync</span>
            </button>
          </div>
        </div>

        {filteredOrders.length === 0 ? (
          <Card className="p-8 text-center">
            <ClipboardList className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-bold text-[#141728]">
              No orders in this view
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {orders.length === 0
                ? "New customer orders appear here automatically in real time."
                : "Try clearing your search or switching status tabs."}
            </p>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 md:hidden">
              {filteredOrders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  settlingId={settlingId}
                  onStatusChange={handleStatusChange}
                  onCollectCash={handleCollectCash}
                />
              ))}
            </div>

            <div className="hidden md:block">
              <OrderTable
                orders={filteredOrders}
                hideBranchColumn={isStaff}
                settlingId={settlingId}
                onStatusChange={handleStatusChange}
                onCollectCash={handleCollectCash}
              />
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
