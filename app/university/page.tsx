"use client";

import React, { useEffect, useState } from "react";
import {
  Building2,
  ClipboardList,
  GraduationCap,
  IndianRupee,
  Landmark,
  Lock,
  Users,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatCard } from "@/components/dashboard/StatCard";
import { SalesChart } from "@/components/dashboard/SalesChart";
import { PopularItems } from "@/components/dashboard/PopularItems";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { fetchAuthSession } from "@/lib/clientCache";
import { SessionUser } from "@/types/user";

interface UniversityData {
  stats: {
    totalBranches: number;
    openBranches: number;
    totalDepartments: number;
    totalUsers: number;
    studentCount: number;
    facultyCount: number;
    managerCount: number;
    totalOrders: number;
    activeOrders: number;
    totalRevenue: number;
  };
  branches: Array<{
    id: string;
    name: string;
    location: string;
    openHours: string;
    isOpen: boolean;
    autoClosedByTime?: boolean;
    _count?: { orders: number; menuItems: number; tables: number };
  }>;
  departments: Array<{
    id: string;
    name: string;
    code?: string | null;
    students: number;
    faculty: number;
  }>;
  popularItems: Array<{
    id: string;
    name: string;
    category: string;
    ordersCount: number;
    revenue: number;
  }>;
}

export default function UniversityPortalPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [data, setData] = useState<UniversityData | null>(null);

  useEffect(() => {
    Promise.all([
      fetchAuthSession(),
      fetch("/api/university/overview", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([authJson, uniJson]) => {
        if (authJson?.authenticated && authJson?.user) {
          setUser(authJson.user);
        }
        if (uniJson) setData(uniJson);
      })
      .finally(() => setAuthLoaded(true));
  }, []);

  const isUni =
    user?.role === "UNIVERSITY" || user?.accountType === "UNIVERSITY";

  return (
    <DashboardLayout
      title="University Executive Portal"
      subtitle="Campus-wide oversight across all canteens, departments & student dining"
    >
      {authLoaded && !isUni ? (
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-[#141728]">
            University Authority Access Only
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Sign in via University Login to view campus-wide executive analytics.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="inline-flex items-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-900">
            <Landmark className="h-4 w-4 text-indigo-600" />
            <span>
              University Oversight • {data?.stats.openBranches ?? 0}/
              {data?.stats.totalBranches ?? 0} Canteens Open Now (IST)
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Campus Revenue"
              value={`₹${Math.round(data?.stats.totalRevenue ?? 0).toLocaleString("en-IN")}`}
              subtitle={`${data?.stats.totalOrders ?? 0} total orders`}
              icon={<IndianRupee className="h-5 w-5" />}
            />
            <StatCard
              title="Campus Canteens"
              value={data?.stats.totalBranches ?? 0}
              subtitle={`${data?.stats.openBranches ?? 0} currently open (IST)`}
              icon={<Building2 className="h-5 w-5" />}
              accentBg="bg-indigo-50 text-indigo-600"
            />
            <StatCard
              title="Registered Community"
              value={data?.stats.totalUsers ?? 0}
              subtitle={`${data?.stats.studentCount ?? 0} students • ${data?.stats.facultyCount ?? 0} faculty`}
              icon={<Users className="h-5 w-5" />}
              accentBg="bg-emerald-50 text-emerald-600"
            />
            <StatCard
              title="Departments"
              value={data?.stats.totalDepartments ?? 0}
              subtitle={`${data?.stats.activeOrders ?? 0} active orders`}
              icon={<GraduationCap className="h-5 w-5" />}
              accentBg="bg-amber-50 text-amber-600"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-6">
              <Card className="overflow-hidden">
                <div className="border-b border-slate-100 px-5 py-4">
                  <h2 className="text-base font-extrabold text-[#141728]">
                    Canteen Compliance &amp; IST Status
                  </h2>
                  <p className="text-xs text-slate-500">
                    Live operating status and menu readiness across campus
                  </p>
                </div>
                <div className="divide-y divide-slate-100">
                  {(data?.branches ?? []).map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
                    >
                      <div>
                        <p className="font-extrabold text-[#141728]">{b.name}</p>
                        <p className="text-slate-500">
                          {b.location} • {b.openHours} IST
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-slate-600">
                          {b._count?.menuItems ?? 0} dishes •{" "}
                          {b._count?.tables ?? 0} tables
                        </span>
                        <Badge
                          variant={
                            b.isOpen
                              ? "success"
                              : b.autoClosedByTime
                              ? "warning"
                              : "danger"
                          }
                        >
                          {b.isOpen
                            ? "Open (IST)"
                            : b.autoClosedByTime
                            ? "Auto-Closed"
                            : "Closed"}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              <Card className="overflow-hidden">
                <div className="border-b border-slate-100 px-5 py-4">
                  <h2 className="text-base font-extrabold text-[#141728]">
                    Department Participation
                  </h2>
                  <p className="text-xs text-slate-500">
                    Students &amp; faculty enrolled per academic department
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2">
                  {(data?.departments ?? []).map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-xs"
                    >
                      <span className="truncate font-bold text-[#141728]">
                        {d.code ? `${d.code} — ` : ""}
                        {d.name}
                      </span>
                      <span className="shrink-0 font-semibold text-slate-600">
                        {d.students}S / {d.faculty}F
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>

            <div className="space-y-6 lg:col-span-5">
              <SalesChart branches={data?.branches ?? []} />
              <PopularItems items={data?.popularItems ?? []} />
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
