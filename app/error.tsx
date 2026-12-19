"use client";

import React from "react";
import { RefreshCw, UtensilsCrossed } from "lucide-react";

export default function GlobalErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#F8F9FC] px-4 text-center">
      <div className="max-w-sm rounded-3xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF1EA] text-[#F96D2F]">
          <UtensilsCrossed className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold text-[#141728]">
            Something went wrong
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            A temporary display or network issue interrupted loading. Tap below to
            restore CanteenX safely.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F96D2F] text-sm font-extrabold text-white shadow-xs transition hover:bg-[#E45A1E] cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Try Again</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined") window.location.href = "/";
            }}
            className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Go to Home
          </button>
        </div>
      </div>
    </div>
  );
}
