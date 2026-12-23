"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Building,
  ClipboardList,
  GraduationCap,
  IndianRupee,
  Lock,
  UserCheck,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatCard } from "@/components/dashboard/StatCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { OrderStatus } from "@/components/orders/OrderStatus";
import { OrderDTO } from "@/types/order";
import { fetchAuthSession } from "@/lib/clientCache";
import { SessionUser } from "@/types/user";

interface DeptOverview {
  department: string;
  coordinator: { name: string; staffId?: string | null };
  stats: {
    totalMembers: number;
    studentCount: number;
    facultyCount: number;
    totalOrders: number;
    totalSpent: number;
  };
  members: Array<{
    id: string;
    name: string;
    accountType: string;
    email?: string | null;
    phone?: string | null;
    rollNumber?: string | null;
    studentOrStaffId?: string | null;
    semester?: string | null;
    loyaltyPoints: number;
    _count?: { orders: number };
  }>;
  recentOrders: OrderDTO[];
}

export default function DepartmentPortalPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [data, setData] = useState<DeptOverview | null>(null);

  useEffect(() => {
    Promise.all([
      fetchAuthSession(),
      fetch("/api/department/overview", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([authJson, deptJson]) => {
        if (authJson?.authenticated && authJson?.user) {
          setUser(authJson.user);
        }
        if (deptJson) setData(deptJson);
      })
      .finally(() => setAuthLoaded(true));
  }, []);

  const isDept =
    user?.role === "DEPARTMENT" || user?.accountType === "DEPARTMENT";

  return (
    <DashboardLayout
      title="Departmental Portal"
      subtitle={
        data?.department
          ? `Department roster & campus meal activity for ${data.department}`
          : "Department coordinator overview"
      }
    >
      {authLoaded && !isDept ? (
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-[#141728]">
            Departmental Access Only
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Sign in via Departmental Login to view your department&apos;s members
            and orders.
          </p>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-[#141728]">
              <Building className="h-4 w-4 text-[#F96D2F]" />
              <span>Department: {data?.department || user?.department}</span>
            </div>

            <Link href="/?order=1">
              <Button>
                <UtensilsCrossed className="h-4 w-4" />
                <span>Order Meals on Storefront</span>
              </Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Dept Members"
              value={data?.stats.totalMembers ?? 0}
              icon={<Users className="h-5 w-5" />}
            />
            <StatCard
              title="Students"
              value={data?.stats.studentCount ?? 0}
              icon={<GraduationCap className="h-5 w-5" />}
              accentBg="bg-indigo-50 text-indigo-600"
            />
            <StatCard
              title="Faculty"
              value={data?.stats.facultyCount ?? 0}
              icon={<UserCheck className="h-5 w-5" />}
              accentBg="bg-emerald-50 text-emerald-600"
            />
            <StatCard
              title="Dept Canteen Spend"
              value={`₹${Math.round(data?.stats.totalSpent ?? 0).toLocaleString("en-IN")}`}
              subtitle={`${data?.stats.totalOrders ?? 0} orders`}
              icon={<IndianRupee className="h-5 w-5" />}
              accentBg="bg-amber-50 text-amber-600"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card className="overflow-hidden lg:col-span-7">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="text-base font-extrabold text-[#141728]">
                  Students &amp; Faculty in {data?.department}
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {(data?.members ?? []).length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">
                    No students or faculty registered in this department yet.
                  </p>
                ) : (
                  (data?.members ?? []).map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs"
                    >
                      <div>
                        <p className="font-extrabold text-[#141728]">{m.name}</p>
                        <p className="text-slate-500">
                          {[m.rollNumber || m.studentOrStaffId, m.semester, m.email || m.phone]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-slate-600">
                          {m._count?.orders ?? 0}{" "}
                          {(m._count?.orders ?? 0) === 1 ? "order" : "orders"}
                        </span>
                        <Badge
                          variant={
                            m.accountType === "FACULTY" ? "info" : "orange"
                          }
                        >
                          {m.accountType}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card className="overflow-hidden lg:col-span-5">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-[#141728]">
                  <ClipboardList className="h-4 w-4 text-[#F96D2F]" />
                  <span>Recent Dept Orders</span>
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {(data?.recentOrders ?? []).length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">
                    No orders placed by department members yet.
                  </p>
                ) : (
                  (data?.recentOrders ?? []).map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between gap-2 px-5 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-extrabold text-[#141728]">
                          {o.orderNumber} • {o.customer?.name || "Member"}
                        </p>
                        <p className="truncate text-slate-500">
                          {o.branch?.name || "Canteen"} —{" "}
                          {o.items
                            .map((i) => `${i.menuItem?.name || "Item"} × ${i.quantity}`)
                            .join(", ")}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <OrderStatus status={o.status} />
                        <span className="font-extrabold text-[#F96D2F]">
                          ₹{o.totalAmount}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
