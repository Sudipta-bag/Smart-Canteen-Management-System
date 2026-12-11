"use client";

import React, { useEffect, useState } from "react";
import { ClipboardList, IndianRupee, TrendingUp, UtensilsCrossed } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { SalesChart } from "@/components/dashboard/SalesChart";
import { PopularItems } from "@/components/dashboard/PopularItems";
import { StatCard } from "@/components/dashboard/StatCard";
import { SessionUser } from "@/types/user";

interface ReportsStats {
  totalRevenue: number;
  totalOrders: number;
  activeOrders: number;
  availableMenuCount: number;
}

export default function ReportsPage() {
  const [branches, setBranches] = useState([]);
  const [popularItems, setPopularItems] = useState([]);
  const [stats, setStats] = useState<ReportsStats | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/dashboard", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch("/api/auth/login", { cache: "no-store" }).then((r) => r.json()),
    ]).then(([data, authData]) => {
      if (data) {
        setBranches(data.branches ?? []);
        setPopularItems(data.popularItems ?? []);
        setStats(data.stats ?? null);
      }
      if (authData?.authenticated && authData?.user) {
        setUser(authData.user);
      }
    });
  }, []);

  const isManager =
    user?.role === "CANTEEN_MANAGER" ||
    user?.accountType === "CANTEEN_MANAGER";

  const avgOrder =
    stats && stats.totalOrders > 0
      ? Math.round(stats.totalRevenue / stats.totalOrders)
      : 0;

  return (
    <DashboardLayout
      title="Reports & Analytics"
      subtitle={
        isManager && user?.branchName
          ? `Sales performance and top-selling dishes for ${user.branchName}`
          : "Branch performance and top-selling dishes"
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Revenue"
            value={`₹${Math.round(stats?.totalRevenue ?? 0).toLocaleString("en-IN")}`}
            icon={<IndianRupee className="h-5 w-5" />}
          />
          <StatCard
            title="Total Orders"
            value={stats?.totalOrders ?? 0}
            icon={<ClipboardList className="h-5 w-5" />}
            accentBg="bg-indigo-50 text-indigo-600"
          />
          <StatCard
            title="Avg Order Value"
            value={`₹${avgOrder.toLocaleString("en-IN")}`}
            icon={<TrendingUp className="h-5 w-5" />}
            accentBg="bg-emerald-50 text-emerald-600"
          />
          <StatCard
            title="Active Dishes"
            value={stats?.availableMenuCount ?? 0}
            icon={<UtensilsCrossed className="h-5 w-5" />}
            accentBg="bg-amber-50 text-amber-600"
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SalesChart branches={branches} />
          <PopularItems items={popularItems} />
        </div>
      </div>
    </DashboardLayout>
  );
}
