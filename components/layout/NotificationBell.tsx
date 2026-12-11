"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bell,
  Building2,
  CheckCheck,
  ChefHat,
  Info,
  ReceiptIndianRupee,
  Shield,
  ShoppingBag,
  Trash2,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";

const SOUND_STORAGE_KEY = "canteenx_notify_sound";

function triggerWebAudioChime(ctx: AudioContext, category?: string) {
  try {
    const isUrgent =
      category === "ORDER" ||
      category === "KITCHEN" ||
      category === "INVENTORY" ||
      category === "WALLET";
    const notes = isUrgent ? [783.99, 987.77, 1174.66] : [880, 1174.66];
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);

      const start = now + idx * 0.09;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.3);
    });
  } catch {
    // ignore Web Audio errors before user gesture
  }
}

export interface NotificationDTO {
  id: string;
  recipientId: string;
  branchId: string | null;
  title: string;
  message: string;
  category: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

interface NotificationBellProps {
  onOpenMyOrders?: () => void;
}

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Kolkata",
  });
}

function CategoryBadge({ category }: { category: string }) {
  switch (category) {
    case "KITCHEN":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
          <ChefHat className="h-4 w-4" />
        </span>
      );
    case "ORDER":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-[#F96D2F]">
          <ShoppingBag className="h-4 w-4" />
        </span>
      );
    case "WALLET":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
          <Wallet className="h-4 w-4" />
        </span>
      );
    case "BILLING":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
          <ReceiptIndianRupee className="h-4 w-4" />
        </span>
      );
    case "INVENTORY":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
          <AlertTriangle className="h-4 w-4" />
        </span>
      );
    case "MENU":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-purple-100 text-purple-700">
          <UtensilsCrossed className="h-4 w-4" />
        </span>
      );
    case "CANTEEN":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
          <Building2 className="h-4 w-4" />
        </span>
      );
    case "ADMIN":
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
          <Shield className="h-4 w-4" />
        </span>
      );
    default:
      return (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
          <Info className="h-4 w-4" />
        </span>
      );
  }
}

export function NotificationBell({ onOpenMyOrders }: NotificationBellProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [authorized, setAuthorized] = useState(true);
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const hasInitializedRef = useRef(false);
  const prevTopIdRef = useRef<string | null>(null);
  const prevUnreadRef = useRef<number>(0);

  const ensureAudioContext = useCallback(() => {
    if (typeof window === "undefined") return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const playNotificationSound = useCallback(
    (category?: string) => {
      if (!soundEnabled) return;
      const ctx = ensureAudioContext();
      if (ctx) triggerWebAudioChime(ctx, category);
    },
    [soundEnabled, ensureAudioContext]
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem(SOUND_STORAGE_KEY);
      if (saved === "off") setSoundEnabled(false);
    } catch {}

    const unlock = () => {
      ensureAudioContext();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [ensureAudioContext]);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.status === 401) {
        setAuthorized(false);
        return;
      }
      if (!res.ok) return;
      setAuthorized(true);
      const data = await res.json();
      const nextList: NotificationDTO[] = Array.isArray(data.notifications)
        ? data.notifications
        : [];
      const nextUnread =
        typeof data.unreadCount === "number" ? data.unreadCount : 0;

      const latest = nextList[0] ?? null;
      if (hasInitializedRef.current) {
        const isNewTop = latest && latest.id !== prevTopIdRef.current && !latest.isRead;
        const unreadGrew = nextUnread > prevUnreadRef.current;
        if (isNewTop || unreadGrew) {
          playNotificationSound(latest?.category);
        }
      } else {
        hasInitializedRef.current = true;
      }

      prevTopIdRef.current = latest?.id ?? null;
      prevUnreadRef.current = nextUnread;

      setNotifications(nextList);
      setUnreadCount(nextUnread);
    } catch {
      // ignore transient polling failure
    }
  }, [playNotificationSound]);

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 5000);
    const onFocus = () => loadNotifications();
    const onVisible = () => {
      if (document.visibilityState === "visible") loadNotifications();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  if (!authorized) {
    return null;
  }

  async function toggleOpen() {
    const next = !open;
    setOpen(next);
    if (next) {
      setLoading(true);
      await loadNotifications();
      setLoading(false);
    }
  }

  async function handleNotificationClick(n: NotificationDTO) {
    if (!n.isRead) {
      setNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      try {
        const res = await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: n.id }),
        });
        if (res.ok) {
          const data = await res.json();
          if (typeof data.unreadCount === "number") {
            setUnreadCount(data.unreadCount);
          }
        }
      } catch {
        // revert not critical on navigation
      }
    }

    setOpen(false);

    if (n.link === "/?myOrders=1" && onOpenMyOrders) {
      onOpenMyOrders();
      return;
    }

    if (n.link) {
      router.push(n.link);
    }
  }

  async function handleMarkAllRead() {
    if (unreadCount === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
    } catch {
      loadNotifications();
    }
  }

  async function handleClearRead() {
    setNotifications((prev) => prev.filter((n) => !n.isRead));
    try {
      await fetch("/api/notifications?clearRead=true", { method: "DELETE" });
      await loadNotifications();
    } catch {
      loadNotifications();
    }
  }

  async function handleDeleteOne(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    const removed = notifications.find((n) => n.id === id);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
    if (removed && !removed.isRead) {
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    try {
      const res = await fetch(`/api/notifications?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const data = await res.json();
        if (typeof data.unreadCount === "number") {
          setUnreadCount(data.unreadCount);
        }
      }
    } catch {
      loadNotifications();
    }
  }

  const hasReadItems = notifications.some((n) => n.isRead);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggleOpen}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        title="Notifications"
        className={`relative flex h-9 w-9 items-center justify-center rounded-xl border transition cursor-pointer ${
          open
            ? "border-[#F96D2F] bg-[#FFF1EA] text-[#F96D2F]"
            : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 hover:text-[#141728]"
        }`}
      >
        <Bell className={`h-4 w-4 ${unreadCount > 0 ? "text-[#F96D2F]" : ""}`} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-gradient-to-r from-[#FF512F] to-[#F96D2F] px-1 text-[10px] font-extrabold leading-none text-white shadow-sm ring-2 ring-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-16 z-50 sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-extrabold text-[#141728]">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[#F96D2F] px-2 py-0.5 text-[10px] font-extrabold text-white">
                  {unreadCount} new
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const next = !soundEnabled;
                  setSoundEnabled(next);
                  try {
                    localStorage.setItem(SOUND_STORAGE_KEY, next ? "on" : "off");
                  } catch {}
                  if (next) {
                    const ctx = ensureAudioContext();
                    if (ctx) triggerWebAudioChime(ctx, "GENERAL");
                  }
                }}
                className={`rounded-lg p-1.5 transition cursor-pointer ${
                  soundEnabled
                    ? "text-emerald-600 hover:bg-emerald-50"
                    : "text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
                }`}
                title={soundEnabled ? "Sound alerts ON (click to mute)" : "Sound alerts muted (click to enable & test)"}
                aria-label={soundEnabled ? "Mute notification sound" : "Enable notification sound"}
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" />
                )}
              </button>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-[#F96D2F] transition hover:bg-[#FFF1EA] cursor-pointer"
                  title="Mark all as read"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Mark all read</span>
                </button>
              )}
              {hasReadItems && (
                <button
                  type="button"
                  onClick={handleClearRead}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
                  title="Clear read notifications"
                  aria-label="Clear read notifications"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
                aria-label="Close notifications"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Notification List */}
          <div className="max-h-[380px] divide-y divide-slate-100 overflow-y-auto">
            {loading && notifications.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                  <Bell className="h-5 w-5" />
                </div>
                <p className="text-xs font-bold text-slate-700">
                  You&apos;re all caught up
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                  Live updates for orders, kitchen readiness, wallet recharges,
                  and inventory alerts appear here automatically.
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleNotificationClick(n)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handleNotificationClick(n);
                    }
                  }}
                  className={`group flex w-full items-start gap-3 px-4 py-3 text-left transition cursor-pointer ${
                    n.isRead
                      ? "bg-white hover:bg-slate-50"
                      : "bg-[#FFF8F4] hover:bg-[#FFF1EA]"
                  }`}
                >
                  <CategoryBadge category={n.category} />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={`text-xs leading-snug ${
                          n.isRead
                            ? "font-bold text-slate-800"
                            : "font-extrabold text-[#141728]"
                        }`}
                      >
                        {n.title}
                      </p>
                      <span className="shrink-0 text-[10px] font-medium text-slate-400">
                        {formatRelativeTime(n.createdAt)}
                      </span>
                    </div>

                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
                      {n.message}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5 pt-0.5">
                    {!n.isRead && (
                      <span
                        className="h-2 w-2 rounded-full bg-[#F96D2F]"
                        title="Unread"
                      />
                    )}
                    <button
                      type="button"
                      onClick={(e) => handleDeleteOne(e, n.id)}
                      className="rounded p-0.5 text-slate-300 opacity-0 transition hover:bg-slate-200 hover:text-slate-600 group-hover:opacity-100 cursor-pointer"
                      aria-label="Dismiss notification"
                      title="Dismiss"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
