import React from "react";
import { Card } from "@/components/ui/Card";

interface BranchStat {
  id: string;
  name: string;
  isOpen: boolean;
  _count?: { orders: number; menuItems: number };
}

export function SalesChart({ branches }: { branches: BranchStat[] }) {
  const maxOrders = Math.max(
    1,
    ...branches.map((b) => b._count?.orders ?? 0)
  );

  return (
    <Card className="p-5">
      <h2 className="text-base font-extrabold text-[#141728]">
        {branches.length <= 1 ? "Canteen Order Volume" : "Branch Order Volume"}
      </h2>
      <p className="mt-0.5 text-xs text-slate-500">
        {branches.length <= 1
          ? "Live order and menu activity for your canteen"
          : "Live distribution across campus canteens"}
      </p>

      <div className="mt-5 space-y-3.5">
        {branches.map((branch) => {
          const count = branch._count?.orders ?? 0;
          const pct = Math.max(8, Math.round((count / maxOrders) * 100));
          return (
            <div key={branch.id} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#141728]">{branch.name}</span>
                <span className="font-semibold text-slate-500">
                  {count} {count === 1 ? "order" : "orders"} (
                  {branch._count?.menuItems ?? 0}{" "}
                  {(branch._count?.menuItems ?? 0) === 1 ? "dish" : "dishes"})
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all ${
                    branch.isOpen ? "bg-[#F96D2F]" : "bg-slate-400"
                  }`}
                  style={{ width: `${count === 0 ? 4 : pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
