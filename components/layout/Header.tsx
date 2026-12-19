"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, ExternalLink } from "lucide-react";
import { NotificationBell } from "./NotificationBell";
import { UniversityLogo } from "@/components/canteenx/UniversityLogo";
import {
  AuthSessionResponse,
  fetchAuthSession,
  getCachedValue,
} from "@/lib/clientCache";
import { SessionUser } from "@/types/user";

interface HeaderProps {
  title: string;
  subtitle?: string;
  onOpenMobileSidebar: () => void;
}

export function Header({
  title,
  subtitle,
  onOpenMobileSidebar,
}: HeaderProps) {
  const [user, setUser] = useState<SessionUser | null>(() => {
    const cached = getCachedValue<AuthSessionResponse>("/api/auth/login");
    return cached?.authenticated && cached?.user ? cached.user : null;
  });

  useEffect(() => {
    const syncAuth = (force = false) => {
      fetchAuthSession(force).then((data) => {
        if (data?.authenticated && data?.user) {
          setUser(data.user);
        } else {
          setUser(null);
        }
      });
    };
    syncAuth(false);
    const onAuthChanged = () => syncAuth(true);
    window.addEventListener("canteen-auth-changed", onAuthChanged);
    window.addEventListener("canteen-updated", onAuthChanged);
    return () => {
      window.removeEventListener("canteen-auth-changed", onAuthChanged);
      window.removeEventListener("canteen-updated", onAuthChanged);
    };
  }, []);

  const hideStorefrontLink =
    user?.role === "ADMIN" ||
    user?.role === "CANTEEN_MANAGER" ||
    user?.role === "CAFETERIA_STAFF";
  return (
    <header className="sticky top-0 z-40 flex h-14 sm:h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 sm:px-6 print:hidden">
      <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="shrink-0 rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden cursor-pointer"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-sm sm:text-lg font-extrabold text-[#141728]">
            {title}
          </h1>
          {subtitle && (
            <p className="hidden sm:block truncate text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <div className="hidden md:block">
          <UniversityLogo variant="full" surface="light" />
        </div>
        <NotificationBell />
        {!hideStorefrontLink && (
          <Link
            href="/"
            title="Open Storefront"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFF1EA] px-2.5 sm:px-3 py-1.5 text-xs font-bold text-[#F96D2F] transition hover:bg-[#FFE3D3]"
          >
            <span className="hidden sm:inline">Open Storefront</span>
            <span className="sm:hidden">Menu</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>
    </header>
  );
}
