"use client";

import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, MessageSquareText, Sparkles, Star, UtensilsCrossed } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { OrderDTO, OrderReviewDTO } from "@/types/order";

export interface ReviewSubmitResponse {
  ok: boolean;
  branchId: string;
  branchRating?: number;
  branchReviewCount: number;
  updatedMenuItems: Array<{
    id: string;
    rating: number;
    reviewCount: number;
  }>;
  orderReviews: OrderReviewDTO[];
}

interface OrderReviewPanelProps {
  order: OrderDTO;
  onSubmitted?: (result: ReviewSubmitResponse) => void;
  compact?: boolean;
}

const STAR_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Needs Work",
  3: "Good",
  4: "Very Good",
  5: "Loved It!",
};

const QUICK_TAGS = [
  "Fresh & Hot",
  "Great Taste",
  "Fast Pickup",
  "Clean Packing",
  "Value for Money",
  "Hygienic",
];

function StarPicker({
  value,
  onChange,
  size = "md",
  label,
}: {
  value: number;
  onChange: (stars: number) => void;
  size?: "sm" | "md";
  label: string;
}) {
  const [hovered, setHovered] = useState(0);
  const activeStars = hovered || value;

  return (
    <div
      className="inline-flex items-center gap-1"
      role="radiogroup"
      aria-label={label}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= activeStars;
        return (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            onMouseEnter={() => setHovered(star)}
            onMouseLeave={() => setHovered(0)}
            aria-label={`${star} star${star === 1 ? "" : "s"}`}
            className="rounded-lg p-0.5 transition-transform hover:scale-110 active:scale-95 cursor-pointer"
          >
            <Star
              className={`${
                size === "sm" ? "h-4.5 w-4.5" : "h-6 w-6"
              } transition-colors ${
                filled
                  ? "fill-amber-400 text-amber-400"
                  : "fill-slate-100 text-slate-300"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}

export function OrderReviewPanel({
  order,
  onSubmitted,
  compact = false,
}: OrderReviewPanelProps) {
  const uniqueItems = useMemo(() => {
    const map = new Map<
      string,
      { menuItemId: string; name: string; quantity: number; isVeg: boolean }
    >();
    for (const item of order.items) {
      const existing = map.get(item.menuItemId);
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        map.set(item.menuItemId, {
          menuItemId: item.menuItemId,
          name: item.menuItem?.name || "Menu Item",
          quantity: item.quantity,
          isVeg: item.menuItem?.isVeg ?? true,
        });
      }
    }
    return Array.from(map.values());
  }, [order.items]);

  const existingBranchReview = useMemo(
    () => order.reviews?.find((r) => r.targetType === "BRANCH"),
    [order.reviews]
  );

  const [branchRating, setBranchRating] = useState<number>(
    existingBranchReview?.rating ?? 0
  );
  const [branchComment, setBranchComment] = useState<string>(
    existingBranchReview?.comment ?? ""
  );
  const [selectedTags, setSelectedTags] = useState<string[]>(() =>
    existingBranchReview?.tags
      ? existingBranchReview.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      : []
  );

  const [itemRatings, setItemRatings] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const r of order.reviews ?? []) {
      if (r.targetType === "MENU_ITEM" && r.menuItemId) {
        initial[r.menuItemId] = r.rating;
      }
    }
    return initial;
  });

  const [itemComments, setItemComments] = useState<Record<string, string>>(
    () => {
      const initial: Record<string, string> = {};
      for (const r of order.reviews ?? []) {
        if (r.targetType === "MENU_ITEM" && r.menuItemId && r.comment) {
          initial[r.menuItemId] = r.comment;
        }
      }
      return initial;
    }
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    const br = order.reviews?.find((r) => r.targetType === "BRANCH");
    setBranchRating(br?.rating ?? 0);
    setBranchComment(br?.comment ?? "");
    setSelectedTags(
      br?.tags
        ? br.tags
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : []
    );
    const nextRatings: Record<string, number> = {};
    const nextComments: Record<string, string> = {};
    for (const r of order.reviews ?? []) {
      if (r.targetType === "MENU_ITEM" && r.menuItemId) {
        nextRatings[r.menuItemId] = r.rating;
        if (r.comment) nextComments[r.menuItemId] = r.comment;
      }
    }
    setItemRatings(nextRatings);
    setItemComments(nextComments);
    setSavedNotice(null);
    setError(null);
  }, [order.id, order.reviews]);

  const hasExistingReviews = (order.reviews?.length ?? 0) > 0;

  function toggleTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedNotice(null);

    const itemReviews = Object.entries(itemRatings)
      .filter(([, rating]) => rating >= 1 && rating <= 5)
      .map(([menuItemId, rating]) => ({
        menuItemId,
        rating,
        comment: itemComments[menuItemId]?.trim() || undefined,
      }));

    if (branchRating < 1 && itemReviews.length === 0) {
      setError("Tap at least one star rating for the canteen or a dish.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          branchRating: branchRating >= 1 ? branchRating : undefined,
          branchComment: branchComment.trim() || undefined,
          branchTags: selectedTags,
          itemReviews,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to submit review.");
        return;
      }

      setSavedNotice(
        data.branchRating
          ? `Review saved! ${order.branch?.name || "Canteen"} live rating is now ★ ${Number(data.branchRating).toFixed(1)}`
          : "Thank you! Your dish ratings are now live."
      );
      onSubmitted?.(data as ReviewSubmitResponse);
    } catch {
      setError("Network error while saving your review.");
    } finally {
      setSubmitting(false);
    }
  }

  if (order.status === "CANCELLED") {
    return null;
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={
        compact
          ? "space-y-4"
          : "rounded-3xl bg-white p-5 sm:p-6 shadow-2xl space-y-4"
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#FC8019]">
            <Sparkles className="h-3.5 w-3.5" />
            Rate Your Order
          </p>
          <h3 className="mt-0.5 text-base sm:text-lg font-extrabold text-[#141728]">
            How was {order.branch?.name || "the canteen"}?
          </h3>
          <p className="text-xs text-slate-500">
            Your stars &amp; feedback update live ratings across CanteenX
          </p>
        </div>

        {hasExistingReviews && (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Rated
          </span>
        )}
      </div>

      {/* Canteen Rating Section */}
      <div className="rounded-2xl border border-orange-100 bg-[#FFF9F5] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold text-[#141728]">
              {order.branch?.name || "Canteen"} Experience
            </p>
            <p className="text-[11px] text-slate-500">
              Service, hygiene &amp; pickup speed
            </p>
          </div>
          <div className="flex items-center gap-2">
            <StarPicker
              value={branchRating}
              onChange={(s) => {
                setBranchRating(s);
                setError(null);
              }}
              label="Rate canteen"
            />
            {branchRating > 0 && (
              <span className="min-w-[64px] text-right text-xs font-extrabold text-[#FC8019]">
                {STAR_LABELS[branchRating]}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_TAGS.map((tag) => {
            const active = selectedTags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                  active
                    ? "bg-[#FC8019] text-white shadow-xs"
                    : "border border-slate-200 bg-white text-slate-600 hover:border-[#FC8019]/50"
                }`}
              >
                {tag}
              </button>
            );
          })}
        </div>

        <div className="relative">
          <MessageSquareText className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
          <textarea
            rows={2}
            value={branchComment}
            onChange={(e) => setBranchComment(e.target.value)}
            placeholder="Share your feedback about the canteen (optional)..."
            className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-8 text-xs text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#FC8019]"
          />
        </div>
      </div>

      {/* Menu Items Rating Section */}
      {uniqueItems.length > 0 && (
        <div className="space-y-2.5">
          <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
            <UtensilsCrossed className="h-3.5 w-3.5 text-[#F96D2F]" />
            Rate Ordered Dishes
          </p>

          <div className="space-y-2">
            {uniqueItems.map((item) => {
              const currentStars = itemRatings[item.menuItemId] ?? 0;
              return (
                <div
                  key={item.menuItemId}
                  className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border ${
                          item.isVeg ? "border-emerald-600" : "border-rose-600"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            item.isVeg ? "bg-emerald-600" : "bg-rose-600"
                          }`}
                        />
                      </span>
                      <p className="truncate text-xs font-extrabold text-[#141728]">
                        {item.name}
                      </p>
                      <span className="text-[11px] font-semibold text-slate-400">
                        ×{item.quantity}
                      </span>
                    </div>

                    <StarPicker
                      value={currentStars}
                      size="sm"
                      onChange={(s) => {
                        setItemRatings((prev) => ({
                          ...prev,
                          [item.menuItemId]: s,
                        }));
                        setError(null);
                      }}
                      label={`Rate ${item.name}`}
                    />
                  </div>

                  {currentStars > 0 && (
                    <input
                      type="text"
                      value={itemComments[item.menuItemId] ?? ""}
                      onChange={(e) =>
                        setItemComments((prev) => ({
                          ...prev,
                          [item.menuItemId]: e.target.value,
                        }))
                      }
                      placeholder={`Review ${item.name} (taste, portion, spice)...`}
                      className="h-8 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#FC8019]"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      <Button type="submit" size="lg" isLoading={submitting} className="w-full h-11">
        <Star className="h-4 w-4 fill-white" />
        <span>
          {hasExistingReviews ? "Update Rating & Review" : "Submit Rating & Review"}
        </span>
      </Button>
    </form>
  );
}

export function OrderReviewModal({
  open,
  order,
  onClose,
  onSubmitted,
}: {
  open: boolean;
  order: OrderDTO | null;
  onClose: () => void;
  onSubmitted?: (result: ReviewSubmitResponse) => void;
}) {
  if (!order) return null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Review Order ${order.orderNumber}`}
    >
      <div className="max-h-[75vh] overflow-y-auto pr-1">
        <OrderReviewPanel
          order={order}
          compact
          onSubmitted={(res) => {
            onSubmitted?.(res);
          }}
        />
      </div>
    </Modal>
  );
}
