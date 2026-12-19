"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Armchair,
  BarChart3,
  BookOpenText,
  Boxes,
  Building2,
  ChefHat,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  ReceiptIndianRupee,
  SlidersHorizontal,
  Users,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  AuthSessionResponse,
  fetchAuthSession,
  getCachedValue,
  invalidateClientCache,
  updateCachedAuthSession,
} from "@/lib/clientCache";
import { SessionUser } from "@/types/user";
import { CanteenXLogo } from "@/components/canteenx/CanteenXLogo";

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  iconColor: string;
}

const adminNavItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, iconColor: "text-sky-400" },
  { href: "/canteens", label: "Canteen Branches", icon: Building2, iconColor: "text-orange-400" },
  { href: "/departments", label: "Departments", icon: GraduationCap, iconColor: "text-indigo-400" },
  { href: "/orders", label: "Orders Overview", icon: ClipboardList, iconColor: "text-amber-400" },
  { href: "/billing", label: "Billing & POS", icon: ReceiptIndianRupee, iconColor: "text-emerald-400" },
  { href: "/customers", label: "Users & Roles", icon: Users, iconColor: "text-violet-400" },
  { href: "/reports", label: "Reports", icon: BarChart3, iconColor: "text-cyan-400" },
  { href: "/settings", label: "Settings", icon: SlidersHorizontal, iconColor: "text-slate-300" },
];

const managerNavItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, iconColor: "text-sky-400" },
  { href: "/menu", label: "Menu Manager", icon: BookOpenText, iconColor: "text-orange-400" },
  { href: "/kitchen", label: "Kitchen Display", icon: ChefHat, iconColor: "text-fuchsia-400" },
  { href: "/orders", label: "Live Orders", icon: ClipboardList, iconColor: "text-amber-400" },
  { href: "/tables", label: "Tables", icon: Armchair, iconColor: "text-indigo-400" },
  { href: "/inventory", label: "Inventory", icon: Boxes, iconColor: "text-emerald-400" },
  { href: "/billing", label: "Billing & POS", icon: ReceiptIndianRupee, iconColor: "text-teal-400" },
  { href: "/reports", label: "Reports", icon: BarChart3, iconColor: "text-cyan-400" },
  { href: "/settings", label: "Canteen Settings", icon: SlidersHorizontal, iconColor: "text-rose-300" },
];

const cafeteriaNavItems: NavItem[] = [
  { href: "/kitchen", label: "Kitchen & Counter", icon: ChefHat, iconColor: "text-fuchsia-400" },
  { href: "/orders", label: "Live Orders", icon: ClipboardList, iconColor: "text-amber-400" },
  { href: "/tables", label: "Tables", icon: Armchair, iconColor: "text-indigo-400" },
];

const universityNavItems: NavItem[] = [
  { href: "/university", label: "University Overview", icon: Building2, iconColor: "text-indigo-400" },
];

const departmentNavItems: NavItem[] = [
  { href: "/department-portal", label: "Department Portal", icon: GraduationCap, iconColor: "text-indigo-400" },
];

const accountsNavItems: NavItem[] = [
  { href: "/accounts", label: "Accounts & Ledger", icon: ReceiptIndianRupee, iconColor: "text-emerald-400" },
];

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(() => {
    const cached = getCachedValue<AuthSessionResponse>("/api/auth/login");
    return cached?.authenticated && cached?.user ? cached.user : null;
  });
  const [authLoaded, setAuthLoaded] = useState<boolean>(() => {
    return getCachedValue<AuthSessionResponse>("/api/auth/login") !== null;
  });
  const onCloseMobileRef = useRef(onCloseMobile);
  onCloseMobileRef.current = onCloseMobile;

  useEffect(() => {
    onCloseMobileRef.current();
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseMobileRef.current();
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [mobileOpen]);

  useEffect(() => {
    const loadAuth = (forceFresh = false) => {
      fetchAuthSession(forceFresh)
        .then((data) => {
          if (data?.authenticated && data?.user) {
            setUser(data.user);
          } else {
            setUser(null);
          }
        })
        .catch(() => {})
        .finally(() => setAuthLoaded(true));
    };
    loadAuth(false);
    const onUpdated = () => loadAuth(true);
    window.addEventListener("canteen-updated", onUpdated);
    window.addEventListener("canteen-auth-changed", onUpdated);
    return () => {
      window.removeEventListener("canteen-updated", onUpdated);
      window.removeEventListener("canteen-auth-changed", onUpdated);
    };
  }, []);

  const role = user?.role;
  const isAdmin = role === "ADMIN" || user?.accountType === "ADMIN";
  const isManager =
    role === "CANTEEN_MANAGER" || user?.accountType === "CANTEEN_MANAGER";
  const isCafeteria =
    role === "CAFETERIA_STAFF" || user?.accountType === "CAFETERIA_STAFF";
  const isUniversity =
    role === "UNIVERSITY" || user?.accountType === "UNIVERSITY";
  const isDepartment =
    role === "DEPARTMENT" || user?.accountType === "DEPARTMENT";
  const isAccounts =
    role === "ACCOUNTS" || user?.accountType === "ACCOUNTS";

  const navItems = !authLoaded
    ? []
    : isAdmin
    ? adminNavItems
    : isManager
    ? managerNavItems
    : isCafeteria
    ? cafeteriaNavItems
    : isUniversity
    ? universityNavItems
    : isDepartment
    ? departmentNavItems
    : isAccounts
    ? accountsNavItems
    : [];

  const homeHref = isAdmin
    ? "/dashboard"
    : isManager
    ? "/menu"
    : isCafeteria
    ? "/kitchen"
    : isUniversity
    ? "/university"
    : isDepartment
    ? "/department-portal"
    : isAccounts
    ? "/accounts"
    : "/";

  const roleBadge = isManager
    ? "Manager"
    : isCafeteria
    ? "Kitchen"
    : isAdmin
    ? "Admin"
    : isUniversity
    ? "University"
    : isDepartment
    ? "Department"
    : isAccounts
    ? "Accounts"
    : "Portal";

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        cache: "no-store",
      });
    } catch {
      // Proceed with client logout cleanup even if network hiccups
    } finally {
      updateCachedAuthSession(null);
      invalidateClientCache();
      setUser(null);
      onCloseMobile();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("canteen-auth-changed"));
        window.location.assign("/");
      }
    }
  }

  const content = (
    <div className="flex h-full min-h-0 flex-col bg-[#141728] text-white">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <Link href={homeHref} className="flex items-center gap-2 text-lg font-extrabold tracking-tight min-w-0">
          <CanteenXLogo variant="full" surface="dark" size="md" />
          {authLoaded && (
            <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-300 shrink-0">
              {roleBadge}
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {user && (
        <div className="mx-3 mt-3 shrink-0 rounded-2xl border border-white/10 bg-white/[0.06] px-3.5 py-3 text-xs">
          <p className="font-extrabold text-white truncate">{user.name}</p>
          <p className="mt-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-300 truncate">
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-xs shadow-emerald-400/60" />
            <span className="truncate">
              {isAdmin
                ? "System Admin"
                : isManager || isCafeteria
                ? user.branchName || user.department || "Canteen Staff"
                : user.accountType}
            </span>
          </p>
        </div>
      )}

      <nav className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain px-3 py-4">
        {!authLoaded ? (
          <div className="space-y-2 px-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <div
                key={n}
                className="h-9 animate-pulse rounded-xl bg-white/10"
              />
            ))}
          </div>
        ) : (
          navItems.map(({ href, label, icon: Icon, iconColor }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                onClick={onCloseMobile}
                className={cn(
                  "group flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm font-semibold transition-all duration-150",
                  active
                    ? "bg-gradient-to-r from-[#F96D2F] to-[#FF8749] text-white shadow-md shadow-[#F96D2F]/25"
                    : "text-slate-300 hover:bg-white/[0.08] hover:text-white"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors",
                    active
                      ? "bg-white/20 text-white"
                      : `bg-white/[0.06] ${iconColor} group-hover:bg-white/10`
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate">{label}</span>
              </Link>
            );
          })
        )}
      </nav>

      <div className="shrink-0 space-y-2 border-t border-white/10 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {user ? (
          <button
            type="button"
            disabled={signingOut}
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500/20 px-3 py-2.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/30 disabled:cursor-wait disabled:opacity-60 cursor-pointer"
          >
            <LogOut className="h-4 w-4" />
            <span>{signingOut ? "Signing Out..." : "Sign Out"}</span>
          </button>
        ) : (
          <Link
            href="/"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
          >
            <UtensilsCrossed className="h-4 w-4 text-[#F96D2F]" />
            <span>Customer Ordering App</span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden h-full w-64 shrink-0 overflow-hidden lg:block print:hidden">
        {content}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex h-dvh w-screen overflow-hidden lg:hidden">
          <div className="h-full max-h-dvh w-64 shrink-0 overflow-hidden shadow-2xl">
            {content}
          </div>
          <div
            className="flex-1 bg-slate-950/60"
            onClick={onCloseMobile}
          />
        </div>
      )}
    </>
  );
}
