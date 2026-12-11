"use client";

import React from "react";
import Link from "next/link";
import { Menu, ExternalLink } from "lucide-react";
import { NotificationBell } from "./NotificationBell";
import { UniversityLogo } from "@/components/canteenx/UniversityLogo";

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
  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 sm:px-6 backdrop-blur-xs">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileSidebar}
          className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 lg:hidden cursor-pointer"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-base sm:text-lg font-extrabold text-[#141728]">
            {title}
          </h1>
          {subtitle && (
            <p className="hidden sm:block text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2.5">
        <div className="hidden md:block">
          <UniversityLogo variant="full" surface="light" />
        </div>
        <NotificationBell />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFF1EA] px-3 py-1.5 text-xs font-bold text-[#F96D2F] transition hover:bg-[#FFE3D3]"
        >
          <span>Open Storefront</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>
    </header>
  );
}
