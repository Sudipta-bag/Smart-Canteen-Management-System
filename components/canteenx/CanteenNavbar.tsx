"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ClipboardList,
  LayoutDashboard,
  LogIn,
  LogOut,
  MapPin,
  Search,
  ShoppingBag,
} from "lucide-react";
import { getInitials } from "@/lib/utils";
import { SessionUser } from "@/types/user";
import { NotificationBell } from "@/components/layout/NotificationBell";
import { UniversityLogo } from "./UniversityLogo";

interface CanteenNavbarProps {
  user: SessionUser | null;
  backLabel?: string;
  onBack?: () => void;
  cartCount?: number;
  onOpenCart?: () => void;
  onOpenMyOrders?: () => void;
  onOpenLogin?: () => void;
  onLogout: () => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
}

export function CanteenNavbar({
  user,
  backLabel,
  onBack,
  cartCount = 0,
  onOpenCart,
  onOpenMyOrders,
  onOpenLogin,
  onLogout,
  searchQuery,
  onSearchChange,
}: CanteenNavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 text-[#141728] shadow-xs backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Left: Brand & Campus Location */}
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-bold text-[#141728] transition hover:bg-slate-200 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>{backLabel || "Back"}</span>
            </button>
          )}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <UniversityLogo variant="full" surface="light" />
            <div className="hidden xs:block h-7 w-px bg-slate-200 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-base sm:text-lg font-extrabold tracking-tight text-[#141728]">
                  Canteen<span className="text-[#F96D2F]">X</span>
                </span>
              </div>
              <p className="hidden sm:flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <MapPin className="h-3 w-3 text-[#F96D2F]" />
                <span className="truncate">Campus Food Hub • 5 Branches</span>
              </p>
            </div>
          </div>
        </div>

        {/* Center: Global Search (Swiggy/Zomato style) */}
        {onSearchChange && (
          <div className="hidden md:flex flex-1 max-w-md mx-4">
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery ?? ""}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search for Biryani, Masala Dosa, Chai, or Canteens..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-xs sm:text-sm text-[#141728] placeholder:text-slate-400 outline-none transition focus:border-[#F96D2F] focus:bg-white focus:ring-3 focus:ring-[#F96D2F]/15"
              />
            </div>
          </div>
        )}

        {/* Right Actions */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          {user && onOpenMyOrders && (
            <button
              type="button"
              onClick={onOpenMyOrders}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-[#F96D2F]/40 hover:text-[#F96D2F] cursor-pointer"
            >
              <ClipboardList className="h-3.5 w-3.5 text-[#F96D2F]" />
              <span className="hidden sm:inline">My Orders</span>
            </button>
          )}

          {(!user ||
            user.role === "ADMIN" ||
            user.role === "CANTEEN_MANAGER") && (
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 sm:px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
              title="Staff & Admin Portal"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-indigo-600" />
              <span className="hidden lg:inline">Admin</span>
            </Link>
          )}

          {onOpenCart && (
            <button
              type="button"
              onClick={onOpenCart}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F96D2F] px-3 sm:px-3.5 py-2 text-xs font-extrabold text-white shadow-sm shadow-[#F96D2F]/25 transition hover:bg-[#E45A1E] cursor-pointer"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Cart</span>
              <span className="rounded-full bg-white/25 px-1.5 py-0.5 text-[11px] leading-none">
                {cartCount}
              </span>
            </button>
          )}

          {user ? (
            <div className="flex items-center gap-2 pl-1">
              <NotificationBell onOpenMyOrders={onOpenMyOrders} />
              <div
                title={user.name}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-[#141728] text-xs font-extrabold text-white"
              >
                {getInitials(user.name)}
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-rose-600 cursor-pointer"
                title="Logout"
                aria-label="Logout"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            onOpenLogin && (
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#141728] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#222742] cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5 text-[#F96D2F]" />
                <span>Sign In</span>
              </button>
            )
          )}
        </div>
      </div>
    </header>
  );
}
