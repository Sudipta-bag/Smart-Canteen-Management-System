"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Lock,
  RefreshCw,
  Search,
  Store,
  Ticket,
  Utensils,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { fetchAuthSession } from "@/lib/clientCache";
import { formatUpiMethodLabel } from "@/lib/upiLinks";
import { OrderDTO, OrderStatus } from "@/types/order";
import { TableDTO, TableStatus } from "@/types/table";
import { SessionUser } from "@/types/user";

type QueueFilter = "ALL" | "PREPARING" | "READY" | "SERVED";

const KDS_SOUND_KEY = "canteenx_kds_sound";

function playNewTicketChime() {
  if (typeof window === "undefined") return;
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    [659.25, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.28);
    });
  } catch {
    // Ignore Web Audio errors prior to gesture
  }
}

function getElapsedMinutes(isoDate: string, nowMs: number): number {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return 0;
  return Math.max(0, Math.floor((nowMs - ts) / 60000));
}

function formatElapsedLabel(mins: number): string {
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export default function KitchenDisplayPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [tables, setTables] = useState<TableDTO[]>([]);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [stageFilter, setStageFilter] = useState<QueueFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const knownOrderIdsRef = useRef<Set<string> | null>(null);
  const soundEnabledRef = useRef(true);
  soundEnabledRef.current = soundEnabled;

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(KDS_SOUND_KEY);
      if (saved === "off") setSoundEnabled(false);
    } catch {
      // ignore storage errors
    }
    const clockTimer = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(clockTimer);
  }, []);

  const loadData = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const authData = await fetchAuthSession();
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
          const nextOrders: OrderDTO[] = ordData.orders ?? [];
          const activeIds = nextOrders
            .filter((o) => !["COMPLETED", "CANCELLED"].includes(o.status))
            .map((o) => o.id);

          if (knownOrderIdsRef.current === null) {
            knownOrderIdsRef.current = new Set(activeIds);
          } else {
            const hasNewTicket = activeIds.some(
              (id) => !knownOrderIdsRef.current!.has(id)
            );
            if (hasNewTicket && soundEnabledRef.current) {
              playNewTicketChime();
            }
            knownOrderIdsRef.current = new Set(activeIds);
          }

          setOrders(nextOrders);
        }
        if (tblRes.ok) {
          const tblData = await tblRes.json();
          setTables(tblData.tables ?? []);
        }
      }
    } finally {
      setAuthLoaded(true);
      if (showSpinner) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") loadData(false);
    }, 6000);
    return () => clearInterval(interval);
  }, [loadData]);

  const isAllowed =
    user?.role === "CAFETERIA_STAFF" || user?.role === "CANTEEN_MANAGER";

  async function advanceOrder(orderId: string, nextStatus: OrderStatus) {
    setUpdatingId(orderId);
    setActionError(null);
    setConfirmCancelId(null);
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
      await loadData(false);
    } catch {
      setActionError("Network error while updating order status.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function collectCash(orderId: string, alsoComplete = false) {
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
      if (alsoComplete) {
        const ordRes = await fetch("/api/orders", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: orderId, status: "COMPLETED" }),
        });
        if (!ordRes.ok) {
          const ordErr = await ordRes.json().catch(() => ({}));
          setActionError(
            ordErr.error || "Cash collected, but failed to complete order."
          );
          await loadData(false);
          return;
        }
      }
      await loadData(false);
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
      loadData(false);
    } catch {
      setActionError("Network error while updating table status.");
    }
  }

  const activeQueue = useMemo(
    () =>
      orders.filter((o) => !["COMPLETED", "CANCELLED"].includes(o.status)),
    [orders]
  );

  const stageCounts = useMemo(() => {
    let preparing = 0;
    let ready = 0;
    let served = 0;
    for (const o of activeQueue) {
      if (o.status === "PENDING" || o.status === "PREPARING") preparing += 1;
      else if (o.status === "READY") ready += 1;
      else if (o.status === "SERVED") served += 1;
    }
    return {
      all: activeQueue.length,
      preparing,
      ready,
      served,
    };
  }, [activeQueue]);

  // Batch dish prep tally across PENDING + PREPARING orders
  const prepTally = useMemo(() => {
    const counts = new Map<string, { name: string; qty: number; isVeg: boolean }>();
    for (const o of activeQueue) {
      if (o.status !== "PENDING" && o.status !== "PREPARING") continue;
      for (const line of o.items) {
        const key = line.menuItemId;
        const name = line.menuItem?.name || "Item";
        const isVeg = line.menuItem?.isVeg ?? true;
        const cur = counts.get(key) ?? { name, qty: 0, isVeg };
        cur.qty += line.quantity;
        counts.set(key, cur);
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.qty - a.qty);
  }, [activeQueue]);

  const filteredQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeQueue.filter((o) => {
      if (
        stageFilter === "PREPARING" &&
        o.status !== "PENDING" &&
        o.status !== "PREPARING"
      ) {
        return false;
      }
      if (stageFilter === "READY" && o.status !== "READY") return false;
      if (stageFilter === "SERVED" && o.status !== "SERVED") return false;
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
  }, [activeQueue, stageFilter, searchQuery]);

  // Map tableId -> active dine-in order number for quick counter awareness
  const activeTableOrders = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of activeQueue) {
      if (o.orderType === "DINE_IN" && o.table?.id && !map.has(o.table.id)) {
        map.set(o.table.id, o.orderNumber);
      }
    }
    return map;
  }, [activeQueue]);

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
        <div className="space-y-5">
          {/* Top Bar: Branch Counter Badge + Search + Sound + Refresh */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-purple-200 bg-purple-50 px-4 py-2 text-xs font-bold text-purple-900">
                <ChefHat className="h-4 w-4 text-purple-600" />
                <span>
                  {user?.branchName || "Canteen"} • {activeQueue.length} active{" "}
                  {activeQueue.length === 1 ? "ticket" : "tickets"}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "ALL", label: "All", count: stageCounts.all },
                    { id: "PREPARING", label: "Preparing", count: stageCounts.preparing },
                    { id: "READY", label: "Ready", count: stageCounts.ready },
                    { id: "SERVED", label: "Served", count: stageCounts.served },
                  ] as const
                ).map((tab) => {
                  const active = stageFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStageFilter(tab.id)}
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        active
                          ? "bg-[#F96D2F] text-white shadow-xs"
                          : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search ORD #, token, customer..."
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs font-medium text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#F96D2F]"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  try {
                    window.localStorage.setItem(
                      KDS_SOUND_KEY,
                      next ? "on" : "off"
                    );
                  } catch {
                    // ignore
                  }
                  if (next) playNewTicketChime();
                }}
                title={
                  soundEnabled
                    ? "New ticket chime ON (click to mute)"
                    : "New ticket chime muted"
                }
                className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                  soundEnabled
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-white text-slate-500"
                }`}
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {soundEnabled ? "Sound On" : "Muted"}
                </span>
              </button>

              <Button
                variant="outline"
                size="sm"
                isLoading={refreshing}
                onClick={() => loadData(true)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Refresh Queue</span>
              </Button>
            </div>
          </div>

          {/* Batch Dish Prep Tally for Kitchen Cook */}
          {prepTally.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-orange-200/70 bg-orange-50/60 px-4 py-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 font-extrabold text-[#141728]">
                <Flame className="h-3.5 w-3.5 text-[#F96D2F]" />
                Prep Tally:
              </span>
              {prepTally.map((item) => (
                <span
                  key={item.name}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200/80 bg-white px-2.5 py-1 text-[11px] font-bold text-[#141728]"
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      item.isVeg ? "bg-emerald-600" : "bg-rose-600"
                    }`}
                  />
                  <span>{item.name}</span>
                  <span className="rounded bg-[#FFF1EA] px-1.5 py-0.5 font-extrabold text-[#F96D2F]">
                    × {item.qty}
                  </span>
                </span>
              ))}
            </div>
          )}

          {actionError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {actionError}
            </div>
          )}

          {filteredQueue.length === 0 ? (
            <Card className="p-8 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-500" />
              <p className="mt-2 text-sm font-bold text-[#141728]">
                {activeQueue.length === 0
                  ? "All caught up! No active kitchen tickets."
                  : "No tickets match this filter."}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {activeQueue.length === 0
                  ? "New customer orders appear here automatically in real time."
                  : "Try clearing your search or switching to All tickets."}
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {filteredQueue.map((order) => {
                const elapsedMins = getElapsedMinutes(order.createdAt, nowMs);
                const borderAccent =
                  order.status === "READY" || order.status === "SERVED"
                    ? "border-l-emerald-500"
                    : elapsedMins >= 18
                    ? "border-l-rose-500"
                    : elapsedMins >= 10
                    ? "border-l-amber-500"
                    : "border-l-[#9C27B0]";

                return (
                  <Card
                    key={order.id}
                    className={`flex flex-col justify-between border-l-4 ${borderAccent} p-4`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-mono text-base font-extrabold text-[#141728]">
                              {order.orderNumber}
                            </p>
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${
                                elapsedMins >= 18
                                  ? "bg-rose-100 text-rose-700"
                                  : elapsedMins >= 10
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {formatElapsedLabel(elapsedMins)}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500">
                            {order.customer?.name || "Walk-in"} •{" "}
                            {order.orderType === "DINE_IN"
                              ? order.table?.label || "Dine-In"
                              : "Counter Pickup"}
                          </p>
                        </div>
                        <Badge
                          variant={
                            order.status === "READY" || order.status === "SERVED"
                              ? "success"
                              : order.status === "PREPARING"
                              ? "orange"
                              : "info"
                          }
                        >
                          {order.status}
                        </Badge>
                      </div>

                      {order.couponToken && (
                        <div className="mt-2 inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                          <Ticket className="h-3 w-3 text-[#F96D2F]" />
                          <span>Pass: {order.couponToken}</span>
                        </div>
                      )}

                      <ul className="mt-2.5 space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs">
                        {order.items.map((line) => (
                          <li
                            key={line.id}
                            className="flex items-center justify-between gap-2 font-semibold text-[#141728]"
                          >
                            <span className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`h-2 w-2 shrink-0 rounded-full ${
                                  line.menuItem?.isVeg !== false
                                    ? "bg-emerald-600"
                                    : "bg-rose-600"
                                }`}
                                title={
                                  line.menuItem?.isVeg !== false
                                    ? "Veg"
                                    : "Non-Veg"
                                }
                              />
                              <span className="truncate">
                                {line.menuItem?.name || "Item"} × {line.quantity}
                              </span>
                            </span>
                            <span className="text-slate-500 shrink-0">
                              ₹{line.totalPrice}
                            </span>
                          </li>
                        ))}
                        {(order.tax > 0 || order.totalAmount !== order.subtotal) && (
                          <li className="flex items-center justify-between border-t border-slate-200/80 pt-1.5 text-[11px] font-bold text-slate-500">
                            <span>
                              Tax &amp; Fees
                            </span>
                            <span>
                              ₹{Math.round(order.totalAmount - order.subtotal)}
                            </span>
                          </li>
                        )}
                      </ul>

                      {order.notes && (
                        <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800">
                          Note: {order.notes}
                        </p>
                      )}

                      <div className="mt-2.5 flex items-center justify-between text-[11px] font-bold">
                        {order.paymentStatus === "PAID" ? (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">
                            PAID •{" "}
                            {formatUpiMethodLabel(
                              order.paymentTransaction?.upiApp,
                              order.paymentMethod
                            )}{" "}
                            (₹{Math.round(order.totalAmount)})
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">
                            CASH DUE ₹{Math.round(order.totalAmount)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                          <Clock className="h-3 w-3" />
                          {new Date(order.createdAt).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {(order.status === "PENDING" ||
                            order.status === "PREPARING") && (
                            <button
                              type="button"
                              disabled={updatingId === order.id}
                              onClick={() =>
                                setConfirmCancelId((prev) =>
                                  prev === order.id ? null : order.id
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Cancel ticket"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Cancel</span>
                            </button>
                          )}

                          {order.paymentStatus === "UNPAID" &&
                            order.status !== "SERVED" && (
                              <Button
                                size="sm"
                                variant="outline"
                                isLoading={updatingId === order.id}
                                onClick={() => collectCash(order.id, false)}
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
                          {order.status === "SERVED" &&
                            (order.paymentStatus === "UNPAID" ? (
                              <Button
                                size="sm"
                                isLoading={updatingId === order.id}
                                onClick={() => collectCash(order.id, true)}
                              >
                                Collect ₹{Math.round(order.totalAmount)} &amp; Complete
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                isLoading={updatingId === order.id}
                                onClick={() => advanceOrder(order.id, "COMPLETED")}
                              >
                                Complete Order
                              </Button>
                            ))}
                        </div>
                      </div>

                      {confirmCancelId === order.id && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px]">
                          <span className="font-bold text-rose-800">
                            Cancel {order.orderNumber}?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmCancelId(null)}
                              className="rounded-lg px-2 py-1 font-bold text-slate-600 hover:bg-white cursor-pointer"
                            >
                              No
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === order.id}
                              onClick={() => advanceOrder(order.id, "CANCELLED")}
                              className="rounded-lg bg-rose-600 px-2.5 py-1 font-bold text-white hover:bg-rose-700 cursor-pointer"
                            >
                              Yes, Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

          {/* Live Table Occupancy Strip */}
          {tables.length > 0 && (
            <Card className="p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Store className="h-4 w-4 text-[#F96D2F]" />
                  <h2 className="text-sm font-extrabold text-[#141728]">
                    Live Dine-In Tables ({user?.branchName})
                  </h2>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {tables.filter((t) => t.status === "AVAILABLE").length}/
                  {tables.length} available
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {tables.map((t) => {
                  const seatedOrder = activeTableOrders.get(t.id);
                  const cardTone =
                    t.status === "AVAILABLE"
                      ? "border-emerald-200 bg-emerald-50/40"
                      : t.status === "OCCUPIED"
                      ? "border-orange-200 bg-orange-50/50"
                      : t.status === "RESERVED"
                      ? "border-indigo-200 bg-indigo-50/40"
                      : "border-amber-200 bg-amber-50/40";

                  return (
                    <div
                      key={t.id}
                      className={`rounded-xl border p-3 text-xs ${cardTone}`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-extrabold text-[#141728] truncate">
                          {t.label || `Table ${t.tableNumber}`}
                        </span>
                        <Utensils className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500">
                        <span>{t.capacity} seats</span>
                        {seatedOrder && (
                          <span className="font-mono text-[10px] font-bold text-[#F96D2F]">
                            {seatedOrder}
                          </span>
                        )}
                      </div>
                      <div className="mt-2">
                        <Select
                          value={t.status}
                          onChange={(e) =>
                            toggleTableStatus(t, e.target.value as TableStatus)
                          }
                          className="h-8 rounded-lg px-2 text-[11px] font-bold"
                        >
                          <option value="AVAILABLE">AVAILABLE</option>
                          <option value="OCCUPIED">OCCUPIED</option>
                          <option value="RESERVED">RESERVED</option>
                          <option value="CLEANING">CLEANING</option>
                        </Select>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
