"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useEffect, useState } from "react";
import { Lock } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { SessionUser } from "@/types/user";

interface CustomerRow {
  id: string;
  name: string;
  accountType?: string;
  email?: string | null;
  phone?: string | null;
  studentOrStaffId?: string | null;
  rollNumber?: string | null;
  department?: string | null;
  semester?: string | null;
  branch?: { id: string; name: string } | null;
  loyaltyPoints: number;
  walletBalance: number;
  _count?: { orders: number };
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  useEffect(() => {
    async function loadDirectory() {
      try {
        const [authRes, custRes] = await Promise.all([
          fetch("/api/auth/login", { cache: "no-store" }),
          fetch("/api/customers", { cache: "no-store" }),
        ]);
        if (authRes.ok) {
          const authData = await authRes.json();
          if (authData?.authenticated && authData?.user) {
            setUser(authData.user);
          }
        }
        if (!custRes.ok) {
          reportActionError(await readApiError(custRes, "Unable to load users directory."));
          return;
        }
        const custData = await custRes.json();
        setCustomers(custData.customers ?? []);
        clearActionError();
      } catch {
        reportActionError("Network error while loading users directory.");
      } finally {
        setAuthLoaded(true);
      }
    }
    loadDirectory();
  }, []);

  const isAdmin =
    user?.role === "ADMIN" || user?.accountType === "ADMIN";

  return (
    <DashboardLayout
      title="Users & Roles"
      subtitle="Students, faculty, admins & canteen managers across campus"
    >
      {authLoaded && !isAdmin ? (
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-[#141728]">
            Admin Access Only
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Only System Admins can view the campus user directory.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {customers.map((c) => (
            <Card key={c.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-[#141728]">
                    {c.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {c.email || c.phone || "Campus Member"}
                  </p>
                  {(c.rollNumber || c.branch?.name || c.department || c.semester) && (
                    <p className="mt-1 text-[11px] font-semibold text-slate-600">
                      {[c.rollNumber, c.branch?.name || c.department, c.semester]
                        .filter(Boolean)
                        .join(" • ")}
                    </p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1">
                  <Badge variant="orange">
                    {c.accountType || "STUDENT"}
                  </Badge>
                  <span className="font-mono text-[10px] text-slate-400">
                    {c.studentOrStaffId || "CAMPUS"}
                  </span>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-center text-xs">
                <div>
                  <p className="text-slate-400">Wallet</p>
                  <p className="font-extrabold text-[#141728]">
                    ₹{Math.round(c.walletBalance)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Points</p>
                  <p className="font-extrabold text-emerald-600">
                    {c.loyaltyPoints}
                  </p>
                </div>
                <div>
                  <p className="text-slate-400">Orders</p>
                  <p className="font-extrabold text-[#F96D2F]">
                    {c._count?.orders ?? 0}
                  </p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}
