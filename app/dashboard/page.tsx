"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Armchair,
  ArrowRight,
  Boxes,
  Building2,
  ClipboardList,
  GraduationCap,
  IndianRupee,
  SlidersHorizontal,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatCard } from "@/components/dashboard/StatCard";
import { RecentOrders } from "@/components/dashboard/RecentOrders";
import { SalesChart } from "@/components/dashboard/SalesChart";
import { PopularItems } from "@/components/dashboard/PopularItems";
import { Card } from "@/components/ui/Card";
import { CanteenHoursCard } from "@/components/canteenx/CanteenHoursCard";
import { fetchAuthSession } from "@/lib/clientCache";
import { OrderDTO } from "@/types/order";
import { SessionUser } from "@/types/user";

interface DashboardData {
  stats: {
    totalRevenue: number;
    totalOrders: number;
    activeOrders: number;
    totalCustomers: number;
    availableMenuCount: number;
    occupiedTables: number;
    totalTables: number;
    lowStockCount: number;
  };
  recentOrders: OrderDTO[];
  popularItems: Array<{
    id: string;
    name: string;
    category: string;
    ordersCount: number;
    revenue: number;
  }>;
  branches: Array<{
    id: string;
    name: string;
    isOpen: boolean;
    _count?: { orders: number; menuItems: number };
  }>;
}

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    let interval: ReturnType<typeof setInterval> | null = null;

    const loadDashboard = () => {
      fetch("/api/dashboard", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then((dashJson) => {
          if (active && dashJson) setData(dashJson);
        })
        .catch((err) => console.error("Dashboard load error:", err));
    };

    fetchAuthSession(true)
      .then((authJson) => {
        if (!active) return;
        const currentUser =
          authJson?.authenticated && authJson?.user ? authJson.user : null;
        setUser(currentUser);
        setAuthLoaded(true);

        if (!currentUser) {
          router.replace("/");
          return;
        }
        const role = currentUser.role || currentUser.accountType;
        if (role === "CAFETERIA_STAFF") {
          router.replace("/kitchen");
          return;
        }
        if (role === "UNIVERSITY") {
          router.replace("/university");
          return;
        }
        if (role === "DEPARTMENT") {
          router.replace("/department-portal");
          return;
        }
        if (role === "ACCOUNTS") {
          router.replace("/accounts");
          return;
        }
        if (role !== "ADMIN" && role !== "CANTEEN_MANAGER") {
          router.replace("/");
          return;
        }

        loadDashboard();
        interval = setInterval(() => {
          if (document.visibilityState === "visible") loadDashboard();
        }, 15_000);
      })
      .catch(() => {
        if (active) {
          setAuthLoaded(true);
          router.replace("/");
        }
      });

    return () => {
      active = false;
      if (interval) clearInterval(interval);
    };
  }, [router]);

  const isAdmin =
    user?.role === "ADMIN" || user?.accountType === "ADMIN";
  const isManager =
    user?.role === "CANTEEN_MANAGER" ||
    user?.accountType === "CANTEEN_MANAGER";
  const canViewDashboard = isAdmin || isManager;

  return (
    <DashboardLayout
      title="Dashboard"
      subtitle={
        isManager && user?.branchName
          ? `Live overview strictly for ${user.branchName}`
          : "Real-time overview across all campus canteen branches"
      }
    >
      {!authLoaded || !canViewDashboard || !data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-7" />
            <div className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-5" />
          </div>
        </div>
      ) : (
      <div className="space-y-6">
        {isAdmin && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Link href="/canteens">
              <Card className="group flex items-center justify-between border-[#F96D2F]/25 bg-gradient-to-br from-[#FFF5EF] to-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F96D2F] text-white">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-[#141728]">
                      Add Canteens &amp; Logins
                    </p>
                    <p className="text-xs text-slate-500">
                      Create branches &amp; set canteen email ID / password
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#F96D2F] transition-transform group-hover:translate-x-1" />
              </Card>
            </Link>

            <Link href="/departments">
              <Card className="group flex items-center justify-between border-indigo-200/70 bg-gradient-to-br from-indigo-50/70 to-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
                    <GraduationCap className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-[#141728]">
                      Add Departments
                    </p>
                    <p className="text-xs text-slate-500">
                      Manage Student &amp; Faculty departments
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-indigo-600 transition-transform group-hover:translate-x-1" />
              </Card>
            </Link>

            <Link href="/customers">
              <Card className="group flex items-center justify-between border-emerald-200/70 bg-gradient-to-br from-emerald-50/70 to-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white">
                    <Users className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-extrabold text-[#141728]">
                      Manage Campus Users
                    </p>
                    <p className="text-xs text-slate-500">
                      View Students, Faculty &amp; Managers
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-emerald-600 transition-transform group-hover:translate-x-1" />
              </Card>
            </Link>
          </div>
        )}

        {isManager && (
          <>
            <CanteenHoursCard />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Link href="/menu">
                <Card className="group flex items-center justify-between border-[#F96D2F]/25 bg-gradient-to-br from-[#FFF5EF] to-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F96D2F] text-white">
                      <UtensilsCrossed className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-[#141728]">
                        Add &amp; Manage Menu
                      </p>
                      <p className="text-xs text-slate-500">
                        Dishes for {user?.branchName || "your canteen"}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#F96D2F] transition-transform group-hover:translate-x-1" />
                </Card>
              </Link>

              <Link href="/tables">
                <Card className="group flex items-center justify-between border-indigo-200/70 bg-gradient-to-br from-indigo-50/70 to-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
                      <Armchair className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-[#141728]">
                        Add &amp; Manage Tables
                      </p>
                      <p className="text-xs text-slate-500">
                        Dine-in tables for {user?.branchName || "your canteen"}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-indigo-600 transition-transform group-hover:translate-x-1" />
                </Card>
              </Link>

              <Link href="/inventory">
                <Card className="group flex items-center justify-between border-emerald-200/70 bg-gradient-to-br from-emerald-50/70 to-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white">
                      <Boxes className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-[#141728]">
                        Add &amp; Track Inventory
                      </p>
                      <p className="text-xs text-slate-500">
                        Ingredients for {user?.branchName || "your canteen"}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-emerald-600 transition-transform group-hover:translate-x-1" />
                </Card>
              </Link>

              <Link href="/settings">
                <Card className="group flex items-center justify-between border-amber-200/70 bg-gradient-to-br from-amber-50/70 to-white p-4 transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-600 text-white">
                      <SlidersHorizontal className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-[#141728]">
                        Canteen Photo &amp; Settings
                      </p>
                      <p className="text-xs text-slate-500">
                        Photo, IST hours, GST &amp; ordering
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-amber-600 transition-transform group-hover:translate-x-1" />
                </Card>
              </Link>
            </div>
          </>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            title="Total Revenue"
            value={`₹${Math.round(data?.stats.totalRevenue ?? 0).toLocaleString("en-IN")}`}
            subtitle={isManager ? "Paid orders at your canteen" : "Paid orders across branches"}
            icon={<IndianRupee className="h-5 w-5" />}
          />
          <StatCard
            title="Active Orders"
            value={data?.stats.activeOrders ?? 0}
            subtitle={`${data?.stats.totalOrders ?? 0} total orders`}
            icon={<ClipboardList className="h-5 w-5" />}
            accentBg="bg-indigo-50 text-indigo-600"
          />
          <StatCard
            title={isManager ? "Canteen Customers" : "Campus Customers"}
            value={data?.stats.totalCustomers ?? 0}
            subtitle={`${data?.stats.availableMenuCount ?? 0} active dishes`}
            icon={<Users className="h-5 w-5" />}
            accentBg="bg-emerald-50 text-emerald-600"
          />
          <StatCard
            title="Low Stock Alerts"
            value={data?.stats.lowStockCount ?? 0}
            subtitle={`${data?.stats.occupiedTables ?? 0}/${data?.stats.totalTables ?? 0} tables occupied`}
            icon={<AlertTriangle className="h-5 w-5" />}
            accentBg="bg-amber-50 text-amber-600"
          />
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <RecentOrders
              orders={data?.recentOrders ?? []}
              branchName={isManager ? user?.branchName : null}
            />
          </div>
          <div className="space-y-6 lg:col-span-5">
            <SalesChart branches={data?.branches ?? []} />
            <PopularItems
              items={data?.popularItems ?? []}
              branchName={isManager ? user?.branchName : null}
            />
          </div>
        </div>
      </div>
      )}
    </DashboardLayout>
  );
}
