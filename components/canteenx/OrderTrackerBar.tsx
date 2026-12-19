"use client";

import React from "react";
import { Check, ChefHat, Clock, PackageCheck, Receipt, XCircle } from "lucide-react";
import { OrderStatus } from "@/types/order";

interface OrderTrackerBarProps {
  status: OrderStatus;
  orderType?: "DINE_IN" | "TAKEAWAY";
  paymentStatus?: "UNPAID" | "PAID" | "REFUNDED";
  compact?: boolean;
  dark?: boolean;
}

const STAGES: Array<{
  key: "PLACED" | "PREPARING" | "READY" | "DONE";
  label: string;
  sublabel?: string;
}> = [
  { key: "PLACED", label: "Placed" },
  { key: "PREPARING", label: "Preparing" },
  { key: "READY", label: "Ready" },
  { key: "DONE", label: "Completed" },
];

function getStageIndex(status: OrderStatus): number {
  switch (status) {
    case "PENDING":
      return 0;
    case "PREPARING":
      return 1;
    case "READY":
      return 2;
    case "SERVED":
    case "COMPLETED":
      return 3;
    default:
      return 0;
  }
}

export function OrderTrackerBar({
  status,
  orderType = "TAKEAWAY",
  paymentStatus,
  compact = false,
  dark = false,
}: OrderTrackerBarProps) {
  if (status === "CANCELLED") {
    return (
      <div
        className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
          dark
            ? "border border-rose-400/30 bg-rose-500/15 text-rose-200"
            : "border border-rose-200 bg-rose-50 text-rose-700"
        }`}
      >
        <span className="inline-flex items-center gap-1.5">
          <XCircle className="h-3.5 w-3.5 shrink-0" />
          <span>Order Cancelled</span>
        </span>
        {paymentStatus === "REFUNDED" && (
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
              dark ? "bg-sky-500/20 text-sky-200" : "bg-sky-100 text-sky-700"
            }`}
          >
            Refunded
          </span>
        )}
      </div>
    );
  }

  const activeIdx = getStageIndex(status);
  const readyLabel = orderType === "DINE_IN" ? "Ready" : "Pickup Ready";
  const doneLabel = status === "SERVED" ? "Served" : "Completed";

  return (
    <div className={compact ? "py-1" : "py-2"}>
      <div className="relative flex items-center justify-between">
        {/* Background track */}
        <div
          className={`absolute left-4 right-4 top-3.5 h-0.5 ${
            dark ? "bg-white/15" : "bg-slate-200"
          }`}
        />
        {/* Filled progress */}
        <div
          className="absolute left-4 top-3.5 h-0.5 bg-emerald-500 transition-all duration-500"
          style={{
            width: `calc(${(activeIdx / (STAGES.length - 1)) * 100}% - ${
              activeIdx === STAGES.length - 1 ? "2rem" : "1rem"
            })`,
          }}
        />

        {STAGES.map((stage, idx) => {
          const isCompleted = idx < activeIdx || (idx === 3 && activeIdx === 3);
          const isCurrent = idx === activeIdx && idx < 3;
          const label =
            stage.key === "READY"
              ? readyLabel
              : stage.key === "DONE"
              ? doneLabel
              : stage.label;

          const Icon =
            stage.key === "PLACED"
              ? Receipt
              : stage.key === "PREPARING"
              ? ChefHat
              : stage.key === "READY"
              ? PackageCheck
              : Check;

          return (
            <div
              key={stage.key}
              className="relative z-10 flex flex-col items-center gap-1"
            >
              <div
                className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[11px] transition-all ${
                  isCompleted
                    ? "border-emerald-500 bg-emerald-500 text-white shadow-xs"
                    : isCurrent
                    ? "border-[#F96D2F] bg-[#F96D2F] text-white shadow-sm ring-4 ring-[#F96D2F]/20"
                    : dark
                    ? "border-white/20 bg-[#1B1F36] text-slate-400"
                    : "border-slate-200 bg-white text-slate-400"
                }`}
              >
                {isCompleted ? (
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                ) : isCurrent ? (
                  stage.key === "PREPARING" ? (
                    <ChefHat className="h-3.5 w-3.5" />
                  ) : (
                    <Clock className="h-3.5 w-3.5" />
                  )
                ) : (
                  <Icon className="h-3 w-3" />
                )}
              </div>
              <span
                className={`text-[10px] font-bold leading-tight text-center ${
                  isCompleted
                    ? dark
                      ? "text-emerald-300"
                      : "text-emerald-700"
                    : isCurrent
                    ? dark
                      ? "text-[#FF8749]"
                      : "text-[#F96D2F]"
                    : dark
                    ? "text-slate-400"
                    : "text-slate-400"
                }`}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
