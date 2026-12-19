"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AlertCircle, X } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { AppFooter } from "./AppFooter";
import { ACTION_ERROR_EVENT } from "@/lib/actionFeedback";

interface DashboardLayoutProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function DashboardLayout({
  title,
  subtitle,
  children,
}: DashboardLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const pathname = usePathname();

  useEffect(() => {
    setActionError(null);
  }, [pathname]);

  useEffect(() => {
    function handleErrorEvent(event: Event) {
      const custom = event as CustomEvent<string | null>;
      setActionError(custom.detail ?? null);
    }
    window.addEventListener(ACTION_ERROR_EVENT, handleErrorEvent);
    return () => window.removeEventListener(ACTION_ERROR_EVENT, handleErrorEvent);
  }, []);

  return (
    <div className="flex min-h-dvh lg:h-dvh lg:overflow-hidden print:h-auto print:overflow-visible bg-[#F8F9FC]">
      <Sidebar
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-h-dvh lg:h-full min-w-0 flex-1 flex-col lg:overflow-y-auto print:h-auto print:overflow-visible">
        <Header
          title={title}
          subtitle={subtitle}
          onOpenMobileSidebar={() => setMobileOpen(true)}
        />
        <main className="mx-auto w-full max-w-[1600px] flex-1 p-3.5 sm:p-6">
          {actionError && (
            <div
              role="alert"
              className="sticky top-2 z-30 mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 shadow-sm"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
                <span>{actionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label="Dismiss error"
                className="cursor-pointer rounded-lg p-1 text-red-500 transition hover:bg-red-100 hover:text-red-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}
          {children}
        </main>
        <AppFooter compact />
      </div>
    </div>
  );
}
