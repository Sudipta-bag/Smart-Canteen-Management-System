"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, MessageSquareQuote, Star } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

export interface ReviewsModalTarget {
  type: "BRANCH" | "MENU_ITEM";
  id: string;
  title: string;
  subtitle?: string;
  currentRating: number;
}

interface ReviewItem {
  id: string;
  orderNumber: string;
  rating: number;
  comment: string | null;
  tags: string | null;
  reviewerName: string;
  reviewerRole: string;
  createdAt: string;
  updatedAt: string;
}

interface ReviewsSummary {
  averageRating: number;
  totalReviews: number;
  distribution: Record<1 | 2 | 3 | 4 | 5, number>;
}

export function ReviewsSheetModal({
  target,
  onClose,
}: {
  target: ReviewsModalTarget | null;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [summary, setSummary] = useState<ReviewsSummary | null>(null);

  useEffect(() => {
    if (!target) return;
    let active = true;
    setLoading(true);
    const param =
      target.type === "BRANCH"
        ? `branchId=${encodeURIComponent(target.id)}`
        : `menuItemId=${encodeURIComponent(target.id)}`;

    fetch(`/api/reviews?${param}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setReviews(Array.isArray(data.reviews) ? data.reviews : []);
        setSummary(data.summary ?? null);
      })
      .catch(() => {
        if (!active) return;
        setReviews([]);
        setSummary(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [target]);

  if (!target) return null;

  const total = summary?.totalReviews ?? 0;
  const displayRating =
    total > 0 && summary?.averageRating
      ? summary.averageRating
      : target.currentRating;

  const formatRole = (role: string) =>
    role === "FACULTY"
      ? "Faculty"
      : role === "STUDENT"
      ? "Student"
      : "Campus User";

  return (
    <Modal open={Boolean(target)} onClose={onClose} title={`${target.title} • Ratings & Reviews`}>
      <div className="max-h-[75vh] space-y-4 overflow-y-auto pr-1">
        {target.subtitle && (
          <p className="text-xs text-slate-500">{target.subtitle}</p>
        )}

        {/* Rating Breakdown Summary Card (Flipkart / Zomato style) */}
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-12">
          <div className="flex flex-col items-center justify-center border-b border-slate-200 pb-3 sm:col-span-4 sm:border-r sm:border-b-0 sm:pr-3 sm:pb-0">
            <div
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xl font-black text-white shadow-xs ${
                total > 0 ? "bg-emerald-600" : "bg-slate-400"
              }`}
            >
              <span>{total > 0 ? displayRating.toFixed(1) : "—"}</span>
              <Star className="h-4 w-4 fill-white text-white" />
            </div>
            <p className="mt-2 text-xs font-bold text-[#141728]">
              {total} {total === 1 ? "Verified Review" : "Verified Reviews"}
            </p>
            {total === 0 && (
              <p className="mt-0.5 text-[10px] text-slate-400">
                No ratings yet
              </p>
            )}
          </div>

          <div className="space-y-1.5 sm:col-span-8">
            {([5, 4, 3, 2, 1] as const).map((star) => {
              const count = summary?.distribution?.[star] ?? 0;
              const pct = total > 0 ? Math.round((count / total) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-2 text-xs">
                  <span className="w-7 font-bold text-slate-600">{star}★</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className={`h-full rounded-full transition-all ${
                        star >= 4
                          ? "bg-emerald-500"
                          : star === 3
                          ? "bg-amber-400"
                          : "bg-rose-500"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-7 text-right text-[11px] font-semibold text-slate-500">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Review List */}
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-20 animate-pulse rounded-2xl bg-slate-100"
              />
            ))}
          </div>
        ) : reviews.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center">
            <MessageSquareQuote className="mx-auto h-7 w-7 text-slate-300" />
            <p className="mt-2 text-sm font-bold text-slate-700">
              No written reviews yet
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Place an order and submit stars from your receipt or My Orders to be
              the first!
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {reviews.map((rev) => {
              const tagList = rev.tags
                ? rev.tags
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean)
                : [];
              return (
                <div
                  key={rev.id}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-extrabold text-[#141728]">
                          {rev.reviewerName}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          {formatRole(rev.reviewerRole)}
                        </span>
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" />
                          Verified Order
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {rev.orderNumber} •{" "}
                        {new Date(rev.updatedAt).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-0.5 rounded-lg px-2 py-0.5 text-xs font-extrabold text-white ${
                        rev.rating >= 4
                          ? "bg-emerald-600"
                          : rev.rating === 3
                          ? "bg-amber-500"
                          : "bg-rose-600"
                      }`}
                    >
                      {rev.rating}
                      <Star className="h-3 w-3 fill-white text-white" />
                    </span>
                  </div>

                  {tagList.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {tagList.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-[#FC8019]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {rev.comment && (
                    <p className="text-xs leading-relaxed text-slate-700">
                      {rev.comment}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}
