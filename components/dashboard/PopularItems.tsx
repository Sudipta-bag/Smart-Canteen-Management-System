import React from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

interface PopularItem {
  id: string;
  name: string;
  category: string;
  ordersCount: number;
  revenue: number;
}

export function PopularItems({
  items,
  branchName,
}: {
  items: PopularItem[];
  branchName?: string | null;
}) {
  return (
    <Card className="p-5">
      <h2 className="text-base font-extrabold text-[#141728]">
        Popular Dishes
      </h2>
      <p className="mt-0.5 text-xs text-slate-500">
        {branchName
          ? `Top-selling dishes at ${branchName}`
          : "Top-selling items across all orders"}
      </p>

      <div className="mt-4 space-y-3">
        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">
            No item sales recorded yet.
          </p>
        ) : (
          items.map((item, idx) => (
            <div
              key={item.id}
              className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#141728] text-xs font-extrabold text-white">
                  #{idx + 1}
                </span>
                <div>
                  <p className="text-sm font-bold text-[#141728]">{item.name}</p>
                  <Badge variant="orange" className="mt-0.5">
                    {item.category}
                  </Badge>
                </div>
              </div>
              <div className="text-right">
                <p className="text-sm font-extrabold text-[#F96D2F]">
                  ₹{item.revenue}
                </p>
                <p className="text-[11px] font-medium text-slate-500">
                  {item.ordersCount} sold
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}
