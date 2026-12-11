import React from "react";
import { cn } from "@/lib/utils";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "default" | "success" | "warning" | "danger" | "orange" | "info";
  className?: string;
}

export function Badge({
  children,
  variant = "default",
  className,
}: BadgeProps) {
  const styles: Record<NonNullable<BadgeProps["variant"]>, string> = {
    default: "bg-slate-100 text-slate-700",
    success: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80",
    warning: "bg-amber-50 text-amber-700 ring-1 ring-amber-200/80",
    danger: "bg-rose-50 text-rose-700 ring-1 ring-rose-200/80",
    orange: "bg-[#FFF1EA] text-[#F96D2F] ring-1 ring-[#F96D2F]/20",
    info: "bg-sky-50 text-sky-700 ring-1 ring-sky-200/80",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        styles[variant],
        className
      )}
    >
      {children}
    </span>
  );
}
