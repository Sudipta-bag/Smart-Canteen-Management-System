"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertCircle, X } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { AppFooter } from "./AppFooter";
import { ACTION_ERROR_EVENT } from "@/lib/actionFeedback";
import {
  AuthSessionResponse,
  fetchAuthSession,
  getCachedValue,
} from "@/lib/clientCache";
import { SessionUser } from "@/types/user";

interface DashboardLayoutProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

const PORTAL_ALLOWED_ROLES = new Set([
  "ADMIN",
  "CANTEEN_MANAGER",
  "CAFETERIA_STAFF",
  "UNIVERSITY",
  "DEPARTMENT",
  "ACCOUNTS",
]);

function hasPortalAccess(user: SessionUser | null): boolean {
  if (!user) return false;
  return (
    PORTAL_ALLOWED_ROLES.has(user.role) ||
    (user.accountType ? PORTAL_ALLOWED_ROLES.has(user.accountType) : false)
  );
}

export function DashboardLayout({
  title,
  subtitle,
  children,
}: DashboardLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [user, setUser] = useState<SessionUser | null>(() => {
    const cached = getCachedValue<AuthSessionResponse>("/api/auth/login");
    return cached?.authenticated && cached?.user ? cached.user : null;
  });
  const [authLoaded, setAuthLoaded] = useState<boolean>(() => {
    return getCachedValue<AuthSessionResponse>("/api/auth/login") !== null;
  });
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    setActionError(null);
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;
    const verifyPortalAuth = (force = false) => {
      fetchAuthSession(force)
        .then((data) => {
          if (cancelled) return;
          if (data?.authenticated && data?.user) {
            setUser(data.user);
          } else {
            setUser(null);
          }
        })
        .catch(() => {
          if (!cancelled) setUser(null);
        })
        .finally(() => {
          if (!cancelled) setAuthLoaded(true);
        });
    };

    verifyPortalAuth(true);
    const onAuthChanged = () => verifyPortalAuth(true);
    window.addEventListener("canteen-auth-changed", onAuthChanged);
    window.addEventListener("canteen-updated", onAuthChanged);
    return () => {
      cancelled = true;
      window.removeEventListener("canteen-auth-changed", onAuthChanged);
      window.removeEventListener("canteen-updated", onAuthChanged);
    };
  }, [pathname]);

  const authorized = hasPortalAccess(user);

  useEffect(() => {
    if (authLoaded && !authorized) {
      router.replace("/");
    }
  }, [authLoaded, authorized, router]);

  useEffect(() => {
    function handleErrorEvent(event: Event) {
      const custom = event as CustomEvent<string | null>;
      setActionError(custom.detail ?? null);
    }
    window.addEventListener(ACTION_ERROR_EVENT, handleErrorEvent);
    return () => window.removeEventListener(ACTION_ERROR_EVENT, handleErrorEvent);
  }, []);

  if (!authLoaded || !authorized) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F8F9FC] px-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-[#F96D2F]/25 border-t-[#F96D2F]" />
          <p className="text-sm font-bold text-[#141728]">
            {!authLoaded ? "Loading portal..." : "Redirecting to storefront..."}
          </p>
        </div>
      </div>
    );
  }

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
        <main className="mx-auto w-full max-w-[1600px] flex-1 p-3 sm:p-4 lg:p-5">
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
