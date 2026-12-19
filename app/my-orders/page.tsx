"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ClipboardList, UtensilsCrossed } from "lucide-react";
import { CanteenNavbar } from "@/components/canteenx/CanteenNavbar";
import {
  MyOrdersPanel,
  ReorderPayload,
} from "@/components/canteenx/MyOrdersPanel";
import {
  OrderReviewModal,
  ReviewSubmitResponse,
} from "@/components/canteenx/OrderReviewPanel";
import { AppFooter } from "@/components/layout/AppFooter";
import { Button } from "@/components/ui/Button";
import { fetchAuthSession, invalidateClientCache, updateCachedAuthSession } from "@/lib/clientCache";
import { OrderDTO } from "@/types/order";
import { SessionUser } from "@/types/user";

export default function MyOrdersPage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [reviewOrderTarget, setReviewOrderTarget] = useState<OrderDTO | null>(null);

  useEffect(() => {
    fetchAuthSession()
      .then((res) => {
        if (res.authenticated && res.user) {
          setUser(res.user);
        } else {
          router.replace("/");
        }
      })
      .finally(() => setLoadingAuth(false));
  }, [router]);

  const handleLogout = useCallback(async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", cache: "no-store" });
    } catch {
      // proceed
    } finally {
      updateCachedAuthSession(null);
      invalidateClientCache();
      router.replace("/");
    }
  }, [router]);

  function handleReviewSubmitted(orderId: string, result: ReviewSubmitResponse) {
    setReviewOrderTarget((prev) =>
      prev && prev.id === orderId ? { ...prev, reviews: result.orderReviews } : prev
    );
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, reviews: result.orderReviews } : o
      )
    );
  }

  function handleReorder(payload: ReorderPayload) {
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(
          "canteenx_pending_reorder",
          JSON.stringify(payload)
        );
      } catch {
        // ignore storage quota errors
      }
    }
    const slug = payload.branch.slug || payload.branch.id;
    router.push(`/?branch=${encodeURIComponent(slug)}`);
  }

  if (loadingAuth) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F8F9FC]">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#F96D2F] border-t-transparent" />
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="flex min-h-dvh flex-col bg-[#F8F9FC]">
      <CanteenNavbar
        user={user}
        backLabel="Canteens"
        onBack={() => router.push("/")}
        onLogout={handleLogout}
      />

      <main className="mx-auto w-full max-w-4xl flex-1 px-3 py-3 sm:px-5 sm:py-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-xl sm:text-2xl font-extrabold text-[#141728]">
              <ClipboardList className="h-6 w-6 text-[#F96D2F]" />
              <span>My Campus Orders</span>
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500">
              Track live kitchen preparation, inspect itemized bills, download receipts, or reorder in one tap
            </p>
          </div>
          <Button onClick={() => router.push("/")} size="sm">
            <UtensilsCrossed className="h-4 w-4" />
            <span>Browse Canteens</span>
          </Button>
        </div>

        <MyOrdersPanel
          orders={orders}
          onOrdersChange={setOrders}
          onSelectCoupon={(order) =>
            router.push(`/?order=${encodeURIComponent(order.orderNumber)}`)
          }
          onRateOrder={(order) => setReviewOrderTarget(order)}
          onReorder={handleReorder}
        />
      </main>

      <OrderReviewModal
        open={Boolean(reviewOrderTarget)}
        order={reviewOrderTarget}
        onClose={() => setReviewOrderTarget(null)}
        onSubmitted={(res) => {
          if (reviewOrderTarget) {
            handleReviewSubmitted(reviewOrderTarget.id, res);
          }
        }}
      />

      <AppFooter compact />
    </div>
  );
}
