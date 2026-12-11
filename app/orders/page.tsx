"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ClipboardList, RefreshCw } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { OrderCard } from "@/components/orders/OrderCard";
import { OrderTable } from "@/components/orders/OrderTable";
import { Card } from "@/components/ui/Card";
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
  const [refreshing, setRefreshing] = useState(false);

  const loadOrders = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const res = await fetch("/api/orders", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders ?? []);
      }
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetch("/api/auth/login", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d?.authenticated && d?.user) setUser(d.user);
      })
      .catch(() => {});

    loadOrders();
    const interval = setInterval(() => loadOrders(false), 5000);
    const onFocus = () => loadOrders(false);
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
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

  const filteredOrders = useMemo(() => {
    if (statusFilter === "ALL") return orders;
    return orders.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  const isManager =
    user?.role === "CANTEEN_MANAGER" ||
    user?.accountType === "CANTEEN_MANAGER";
  const isStaff =
    isManager ||
    user?.role === "CAFETERIA_STAFF" ||
    user?.accountType === "CAFETERIA_STAFF";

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
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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

          <button
            type="button"
            onClick={() => loadOrders(true)}
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-[#F96D2F]" : ""}`}
            />
            <span>Live Sync</span>
          </button>
        </div>

        {filteredOrders.length === 0 ? (
          <Card className="p-8 text-center">
            <ClipboardList className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-2 text-sm font-bold text-[#141728]">
              No orders in this view
            </p>
            <p className="mt-1 text-xs text-slate-500">
              New customer orders appear here automatically in real time.
            </p>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-4 md:hidden">
              {filteredOrders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  onStatusChange={handleStatusChange}
                />
              ))}
            </div>

            <div className="hidden md:block">
              <OrderTable
                orders={filteredOrders}
                onStatusChange={handleStatusChange}
              />
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
