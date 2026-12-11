"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Lock,
  RefreshCw,
  Store,
  Utensils,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { OrderDTO, OrderStatus } from "@/types/order";
import { TableDTO, TableStatus } from "@/types/table";
import { SessionUser } from "@/types/user";

export default function KitchenDisplayPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [tables, setTables] = useState<TableDTO[]>([]);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const authRes = await fetch("/api/auth/login", { cache: "no-store" });
      const authData = await authRes.json();
      const logged: SessionUser | null =
        authData?.authenticated && authData?.user ? authData.user : null;
      setUser(logged);

      if (
        logged &&
        (logged.role === "CAFETERIA_STAFF" || logged.role === "CANTEEN_MANAGER")
      ) {
        const [ordRes, tblRes] = await Promise.all([
          fetch("/api/orders", { cache: "no-store" }),
          fetch("/api/tables", { cache: "no-store" }),
        ]);
        if (ordRes.ok) {
          const ordData = await ordRes.json();
          setOrders(ordData.orders ?? []);
        }
        if (tblRes.ok) {
          const tblData = await tblRes.json();
          setTables(tblData.tables ?? []);
        }
      }
    } finally {
      setAuthLoaded(true);
    }
  }, []);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 4000);
    return () => clearInterval(interval);
  }, [loadData]);

  const isAllowed =
    user?.role === "CAFETERIA_STAFF" || user?.role === "CANTEEN_MANAGER";

  async function advanceOrder(orderId: string, nextStatus: OrderStatus) {
    setUpdatingId(orderId);
    setActionError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: orderId, status: nextStatus }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setActionError(data.error || "Unable to update order status.");
        return;
      }
      await loadData();
    } catch {
      setActionError("Network error while updating order status.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function collectCash(orderId: string) {
    setUpdatingId(orderId);
    setActionError(null);
    try {
      const res = await fetch("/api/billing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, paymentMethod: "CASH" }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setActionError(data.error || "Unable to settle cash payment.");
        return;
      }
      await loadData();
    } catch {
      setActionError("Network error while settling cash payment.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function toggleTableStatus(table: TableDTO, nextStatus: TableStatus) {
    setActionError(null);
    try {
      const res = await fetch("/api/tables", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: table.id, status: nextStatus }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setActionError(data.error || "Unable to update table status.");
        return;
      }
      loadData();
    } catch {
      setActionError("Network error while updating table status.");
    }
  }

  const activeQueue = useMemo(
    () =>
      orders.filter(
        (o) => !["COMPLETED", "CANCELLED"].includes(o.status)
      ),
    [orders]
  );

  return (
    <DashboardLayout
      title="Cafeteria Kitchen & Counter Display"
      subtitle={
        isAllowed && user?.branchName
          ? `Live prep queue & counter handoff exclusively for ${user.branchName}`
          : "Live kitchen order queue"
      }
    >
      {authLoaded && !isAllowed ? (
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-[#141728]">
            Cafeteria / Canteen Staff Only
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Only Cafeteria Management and Canteen Management accounts can operate
            this kitchen queue.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-2 text-xs font-bold text-purple-900">
              <ChefHat className="h-4 w-4 text-purple-600" />
              <span>
                {user?.branchName || "Canteen"} • {activeQueue.length} active
                tickets
              </span>
            </div>
            <Button variant="outline" size="sm" onClick={loadData}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh Queue</span>
            </Button>
          </div>

          {actionError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {actionError}
            </div>
          )}

          {activeQueue.length === 0 ? (
            <Card className="p-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="mt-2 text-sm font-bold text-[#141728]">
                All caught up! No active kitchen tickets.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                New customer pre-orders appear here automatically every 4 seconds.
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {activeQueue.map((order) => (
                <Card
                  key={order.id}
                  className="flex flex-col justify-between border-l-4 border-l-[#9C27B0] p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-base font-extrabold text-[#141728]">
                          {order.orderNumber}
                        </p>
                        <p className="text-xs text-slate-500">
                          {order.customer?.name || "Walk-in"} •{" "}
                          {order.orderType === "DINE_IN"
                            ? order.table?.label || "Dine-In"
                            : "Counter Pickup"}
                        </p>
                      </div>
                      <Badge
                        variant={
                          order.status === "READY"
                            ? "success"
                            : order.status === "PREPARING"
                            ? "orange"
                            : "info"
                        }
                      >
                        {order.status}
                      </Badge>
                    </div>

                    <ul className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs">
                      {order.items.map((line) => (
                        <li
                          key={line.id}
                          className="flex items-center justify-between font-semibold text-[#141728]"
                        >
                          <span>
                            {line.menuItem?.name || "Item"} × {line.quantity}
                          </span>
                          <span className="text-slate-500">
                            ₹{line.totalPrice}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {order.notes && (
                      <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800">
                        Note: {order.notes}
                      </p>
                    )}

                    <div className="mt-2.5 flex items-center justify-between text-[11px] font-bold">
                      {order.paymentStatus === "PAID" ? (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                          PAID • {order.paymentMethod || "UPI"} (₹{Math.round(order.totalAmount)})
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">
                          CASH DUE ₹{Math.round(order.totalAmount)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {new Date(order.createdAt).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>

                    <div className="flex flex-wrap items-center gap-2">
                      {order.paymentStatus === "UNPAID" && (
                        <Button
                          size="sm"
                          variant="outline"
                          isLoading={updatingId === order.id}
                          onClick={() => collectCash(order.id)}
                        >
                          Collect Cash
                        </Button>
                      )}
                      {order.status === "PENDING" && (
                        <Button
                          size="sm"
                          isLoading={updatingId === order.id}
                          onClick={() => advanceOrder(order.id, "PREPARING")}
                        >
                          Start Preparing
                        </Button>
                      )}
                      {order.status === "PREPARING" && (
                        <Button
                          size="sm"
                          isLoading={updatingId === order.id}
                          onClick={() => advanceOrder(order.id, "READY")}
                        >
                          Mark Ready
                        </Button>
                      )}
                      {order.status === "READY" && (
                        <Button
                          size="sm"
                          isLoading={updatingId === order.id}
                          onClick={() => advanceOrder(order.id, "SERVED")}
                        >
                          Mark Served
                        </Button>
                      )}
                      {order.status === "SERVED" && (
                        <Button
                          size="sm"
                          isLoading={updatingId === order.id}
                          onClick={() => advanceOrder(order.id, "COMPLETED")}
                        >
                          Complete Order
                        </Button>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          {/* Live Table Occupancy Strip */}
          {tables.length > 0 && (
            <Card className="p-5">
              <div className="mb-3 flex items-center gap-2">
                <Store className="h-4 w-4 text-[#F96D2F]" />
                <h2 className="text-sm font-extrabold text-[#141728]">
                  Live Dine-In Tables ({user?.branchName})
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {tables.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-[#141728]">
                        {t.label || `Table ${t.tableNumber}`}
                      </span>
                      <Utensils className="h-3.5 w-3.5 text-slate-400" />
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {t.capacity} seats
                    </p>
                    <select
                      value={t.status}
                      onChange={(e) =>
                        toggleTableStatus(t, e.target.value as TableStatus)
                      }
                      className="mt-2 h-7 w-full rounded-lg border border-slate-200 bg-white px-1.5 text-[11px] font-bold text-[#141728]"
                    >
                      <option value="AVAILABLE">AVAILABLE</option>
                      <option value="OCCUPIED">OCCUPIED</option>
                      <option value="RESERVED">RESERVED</option>
                      <option value="CLEANING">CLEANING</option>
                    </select>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
