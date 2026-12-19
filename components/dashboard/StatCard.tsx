import React from "react";
import { Card } from "@/components/ui/Card";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  accentBg?: string;
}

export function StatCard({
  title,
  value,
  subtitle,
  icon,
  accentBg = "bg-[#FFF1EA] text-[#F96D2F]",
}: StatCardProps) {
  return (
    <Card className="p-3.5 sm:p-4 transition hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {title}
          </p>
          <p className="mt-1.5 text-xl sm:text-2xl font-extrabold text-[#141728]">{value}</p>
          {subtitle && (
            <p className="mt-1 text-xs font-medium text-slate-500">
              {subtitle}
            </p>
          )}
        </div>
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${accentBg}`}
        >
          {icon}
        </div>
      </div>
    </Card>
  );
}
