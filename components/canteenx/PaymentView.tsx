"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  ThumbsUp,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CartItem } from "@/types/menu";
import { PaymentMethod } from "@/types/order";
import {
  buildUpiAppDeepLink,
  detectDevicePlatform,
  DevicePlatform,
} from "@/lib/upiLinks";
import type {
  RankedUpiApp,
  UpiRecommendationResult,
} from "@/services/upiRecommendationService";
import { QrMatrix } from "./QrMatrix";
import {
  UPI_APPS_CATALOG,
  UpiAppId,
  UpiBrandLogo,
} from "./UpiBrandLogos";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: unknown) => void) => void;
    };
  }
}

export interface PaymentMeta {
  gatewayOrderId?: string;
  upiApp?: string;
  upiId?: string;
}

interface PaymentViewProps {
  branchId?: string;
  branchName: string;
  items: CartItem[];
  walletBalance?: number;
  orderType?: "TAKEAWAY" | "DINE_IN";
  tableId?: string;
  gstPercent?: number;
  packagingCharge?: number;
  allowUpiPayment?: boolean;
  allowCashPayment?: boolean;
  loading: boolean;
  error: string | null;
  onPayNow: (method: PaymentMethod, meta?: PaymentMeta) => void;
}

interface GatewaySession {
  gatewayOrderId: string;
  amount: number;
  branchName: string;
  merchantVpa: string;
  payeeName?: string;
  upiApp: string;
  upiId: string | null;
  upiUri: string;
  mode?: "COLLECT" | "INTENT_QR";
  paymentFlowMode?: "GATEWAY" | "DIRECT_UPI";
  isConfiguredMerchant?: boolean;
  expiresAt?: string;
  razorpay?: {
    keyId: string;
    orderId: string;
    amountPaise: number;
  } | null;
  status: string;
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PaymentView({
  branchId,
  branchName,
  items,
  orderType = "TAKEAWAY",
  tableId,
  gstPercent = 5,
  packagingCharge = 0,
  allowUpiPayment = true,
  allowCashPayment = true,
  loading,
  error,
  onPayNow,
}: PaymentViewProps) {
  const [section, setSection] = useState<"UPI" | "CASH">(
    allowUpiPayment ? "UPI" : "CASH"
  );
  const [selectedApp, setSelectedApp] = useState<UpiAppId>("Navi");
  const [upiId, setUpiId] = useState("");
  const [allAppsOpen, setAllAppsOpen] = useState(false);

  useEffect(() => {
    if (!allowUpiPayment && allowCashPayment) {
      setSection("CASH");
    } else if (allowUpiPayment && !allowCashPayment) {
      setSection("UPI");
    }
  }, [allowUpiPayment, allowCashPayment]);

  const [initiating, setInitiating] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [gatewaySession, setGatewaySession] = useState<GatewaySession | null>(
    null
  );
  const [redirectingApp, setRedirectingApp] = useState<UpiAppId | null>(null);
  const [copiedUri, setCopiedUri] = useState(false);
  const [platform, setPlatform] = useState<DevicePlatform>("desktop");
  const [collectInputOpen, setCollectInputOpen] = useState(false);
  const [inlineUpiId, setInlineUpiId] = useState("");
  const [secondsRemaining, setSecondsRemaining] = useState(300);
  const [liveStatus, setLiveStatus] = useState<string>("INITIATED");
  const [intentLaunched, setIntentLaunched] = useState(false);
  const [showQrOnMobile, setShowQrOnMobile] = useState(false);
  const [utrInput, setUtrInput] = useState("");
  const [submittingUtr, setSubmittingUtr] = useState(false);

  const [recommendation, setRecommendation] =
    useState<UpiRecommendationResult | null>(null);
  const [loadingRecommendation, setLoadingRecommendation] = useState(false);
  const userPickedAppRef = useRef(false);

  const autoCompletedRef = useRef<string | null>(null);
  const initiatingLockRef = useRef(false);
  const onPayNowRef = useRef(onPayNow);
  onPayNowRef.current = onPayNow;
  const gatewaySessionRef = useRef<GatewaySession | null>(null);
  gatewaySessionRef.current = gatewaySession;

  const cancelGatewayRecord = useCallback((session: GatewaySession | null) => {
    setGatewaySession(null);
    setRedirectingApp(null);
    setIntentLaunched(false);
    setShowQrOnMobile(false);
    setUtrInput("");
    if (session?.gatewayOrderId) {
      fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cancel",
          gatewayOrderId: session.gatewayOrderId,
        }),
      }).catch(() => {});
    }
  }, []);

  useEffect(() => {
    setPlatform(detectDevicePlatform());
  }, []);

  // Support Mobile Back / Browser Back closing Payment sub-modals cleanly
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const overlay = event.state?.cxPayOverlay as string | undefined;
      if (overlay !== "all-apps") {
        setAllAppsOpen(false);
      }
      if (overlay !== "gateway" && gatewaySessionRef.current) {
        cancelGatewayRecord(gatewaySessionRef.current);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [cancelGatewayRecord]);

  const triggerOrderCompletion = useCallback((session: GatewaySession) => {
    if (autoCompletedRef.current === session.gatewayOrderId) return;
    autoCompletedRef.current = session.gatewayOrderId;
    onPayNowRef.current("UPI", {
      gatewayOrderId: session.gatewayOrderId,
      upiApp: session.upiApp,
      upiId: session.upiId || undefined,
    });
  }, []);

  const launchExternalDeepLink = useCallback((deepLink: string) => {
    if (typeof document === "undefined") return;
    try {
      const anchor = document.createElement("a");
      anchor.href = deepLink;
      anchor.rel = "noopener noreferrer";
      anchor.style.display = "none";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch {
      // Fallback: user can still tap the direct deep-link button
    }
  }, []);

  // Launch mobile UPI App directly without unloading/blanking the active web tab
  useEffect(() => {
    if (!redirectingApp || !gatewaySession) return;
    const currentApp = redirectingApp;
    const currentSession = gatewaySession;
    const timer = setTimeout(() => {
      setRedirectingApp(null);
      if (
        platform !== "desktop" &&
        currentSession.mode !== "COLLECT" &&
        !currentSession.razorpay
      ) {
        const deepLink = buildUpiAppDeepLink(
          currentSession.upiUri,
          currentApp,
          platform
        );
        setIntentLaunched(true);
        launchExternalDeepLink(deepLink);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [redirectingApp, gatewaySession, platform, launchExternalDeepLink]);

  // Real-time 2s polling + focus/visibility re-check for Webhook / Razorpay authorization
  useEffect(() => {
    if (!gatewaySession) return;
    const gwId = gatewaySession.gatewayOrderId;

    const checkPaymentStatus = async () => {
      try {
        const res = await fetch(
          `/api/payments?gatewayOrderId=${encodeURIComponent(gwId)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const data = await res.json();
        const status = data?.transaction?.status;
        if (status) {
          setLiveStatus(status);
          if (status === "AUTHORIZED" || status === "VERIFIED") {
            triggerOrderCompletion(gatewaySession);
          }
        }
      } catch {
        // Ignore transient network failures during polling
      }
    };

    const pollInterval = setInterval(checkPaymentStatus, 2000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        checkPaymentStatus();
      }
    };
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    return () => {
      clearInterval(pollInterval);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [gatewaySession, triggerOrderCompletion]);

  // 5-minute checkout session countdown timer
  useEffect(() => {
    if (!gatewaySession) return;
    const targetMs = gatewaySession.expiresAt
      ? new Date(gatewaySession.expiresAt).getTime()
      : Date.now() + 5 * 60 * 1000;

    const updateTimer = () => {
      const rem = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      setSecondsRemaining(rem);
    };
    updateTimer();
    const id = setInterval(updateTimer, 1000);
    return () => clearInterval(id);
  }, [gatewaySession]);

  const subtotal = items.reduce(
    (sum, item) => sum + item.menuItem.price * item.quantity,
    0
  );
  const gst = Math.round((subtotal * gstPercent) / 100);
  const packaging =
    orderType === "TAKEAWAY" ? Math.round(Math.max(0, packagingCharge)) : 0;
  const total = subtotal + gst + packaging;

  // Fetch dynamic UPI app recommendations
  useEffect(() => {
    if (!allowUpiPayment) return;
    let cancelled = false;
    const controller = new AbortController();

    async function fetchRecommendations() {
      setLoadingRecommendation(true);
      try {
        let installedApps: string[] = [];
        try {
          const raw = window.localStorage.getItem("cx_upi_device_apps");
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) installedApps = parsed;
          }
        } catch {
          // Ignore storage read issues
        }

        const params = new URLSearchParams({
          amount: String(total),
          platform,
        });
        if (branchId) params.set("branchId", branchId);
        if (installedApps.length > 0) {
          params.set("installedApps", installedApps.join(","));
        }

        const res = await fetch(`/api/payments/recommend?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = (await res.json()) as UpiRecommendationResult;
        if (!cancelled && data?.recommendedApp) {
          setRecommendation(data);
          if (!userPickedAppRef.current) {
            setSelectedApp(data.recommendedApp.id);
          }
        }
      } catch {
        // Fallback to catalog ordering silently on abort/offline
      } finally {
        if (!cancelled) setLoadingRecommendation(false);
      }
    }

    fetchRecommendations();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [allowUpiPayment, total, branchId, platform]);

  const fallbackApps: RankedUpiApp[] = UPI_APPS_CATALOG.map((app, index) => ({
    id: app.id,
    name: app.name,
    tagline: app.tagline,
    rank: index + 1,
    score: 90 - index * 2,
    reasonTag: index === 0 ? "Fast 1-tap UPI" : "Instant Success",
    badgeText: null,
    cashbackAmount: 0,
    minOrderAmount: 0,
    offerUnlocked: false,
    amountToUnlock: 0,
    campaignTitle: null,
    campaignSubtitle: null,
    campaignSource: "NONE",
    successRatePercent: Math.round(app.defaultReliability * 100),
    healthStatus: "OPTIMAL",
    userSuccessCount: 0,
    lastUsedAt: null,
    isLastUsed: false,
    installedOnDevice: false,
    breakdown: {
      userAffinityScore: 0,
      successRateScore: Math.round(app.defaultReliability * 25 * 10) / 10,
      offerScore: 0,
      deviceScore: 5,
      experimentDelta: 0,
    },
  }));

  const recommendedApp = recommendation?.recommendedApp ?? fallbackApps[0];
  const topPicks = recommendation?.topPicks ?? fallbackApps.slice(0, 5);
  const rankedAllApps = recommendation?.allApps ?? fallbackApps;

  async function openRazorpayModal(session: GatewaySession) {
    if (!session.razorpay) return;
    const loaded = await loadRazorpayCheckoutScript();
    if (!loaded || !window.Razorpay) {
      setLocalError(
        "Unable to load payment gateway checkout. Please retry or use UPI QR below."
      );
      return;
    }

    const rzp = new window.Razorpay({
      key: session.razorpay.keyId,
      amount: session.razorpay.amountPaise,
      currency: "INR",
      name: session.payeeName || "CanteenX",
      description: `Campus Order at ${session.branchName}`,
      order_id: session.razorpay.orderId,
      prefill: session.upiId ? { vpa: session.upiId } : undefined,
      theme: { color: "#F96D2F" },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        try {
          const verifyRes = await fetch("/api/payments", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "verify_razorpay",
              gatewayOrderId: session.gatewayOrderId,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            }),
          });
          if (!verifyRes.ok) {
            const err = await verifyRes.json().catch(() => null);
            setLocalError(err?.error || "Payment verification failed.");
            return;
          }
          setLiveStatus("AUTHORIZED");
          triggerOrderCompletion(session);
        } catch {
          setLocalError("Network error while verifying gateway payment.");
        }
      },
    });
    rzp.on("payment.failed", () => {
      setLocalError("Payment was declined or cancelled in the gateway.");
    });
    rzp.open();
  }

  async function startUpiGateway(app: UpiAppId, customUpi?: string) {
    if (initiatingLockRef.current || items.length === 0) return;
    setLocalError(null);
    const trimmedUpi = (customUpi ?? "").trim();
    if (trimmedUpi && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(trimmedUpi)) {
      setLocalError("Please enter a valid UPI ID (e.g. yourname@okaxis).");
      return;
    }

    initiatingLockRef.current = true;
    setInitiating(true);
    setIntentLaunched(false);
    setShowQrOnMobile(false);
    setUtrInput("");
    setLiveStatus("INITIATED");
    autoCompletedRef.current = null;

    try {
      try {
        const raw = window.localStorage.getItem("cx_upi_device_apps");
        const prev = raw ? (JSON.parse(raw) as string[]) : [];
        const next = Array.from(
          new Set([app, ...(Array.isArray(prev) ? prev : [])])
        ).slice(0, 7);
        window.localStorage.setItem("cx_upi_device_apps", JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }

      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "initiate",
          branchId,
          tableId: orderType === "DINE_IN" && tableId ? tableId : undefined,
          orderType,
          upiApp: app,
          upiId: trimmedUpi || undefined,
          items: items.map((c) => ({
            menuItemId: c.menuItem.id,
            quantity: c.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.payment) {
        setLocalError(data.error || "Unable to initiate UPI payment.");
        return;
      }

      const nextSession: GatewaySession = data.payment;
      setAllAppsOpen(false);
      setSelectedApp(app);
      setGatewaySession(nextSession);

      if (typeof window !== "undefined") {
        const currentState = window.history.state || {};
        if (currentState.cxPayOverlay === "all-apps") {
          window.history.replaceState(
            { ...currentState, cxPayOverlay: "gateway" },
            "",
            window.location.href
          );
        } else {
          window.history.pushState(
            { ...currentState, cxPayOverlay: "gateway" },
            "",
            window.location.href
          );
        }
      }

      if (nextSession.razorpay) {
        await openRazorpayModal(nextSession);
      } else if (platform !== "desktop" && nextSession.mode !== "COLLECT") {
        setRedirectingApp(app);
      } else {
        setRedirectingApp(null);
      }
    } catch {
      setLocalError("Network error while connecting to UPI gateway.");
    } finally {
      initiatingLockRef.current = false;
      setInitiating(false);
    }
  }

  function openAllAppsModal() {
    setLocalError(null);
    setAllAppsOpen(true);
    if (
      typeof window !== "undefined" &&
      window.history.state?.cxPayOverlay !== "all-apps"
    ) {
      window.history.pushState(
        { ...(window.history.state || {}), cxPayOverlay: "all-apps" },
        "",
        window.location.href
      );
    }
  }

  function closeAllAppsModal() {
    if (
      typeof window !== "undefined" &&
      window.history.state?.cxPayOverlay === "all-apps"
    ) {
      window.history.back();
      return;
    }
    setAllAppsOpen(false);
  }

  async function cancelGateway() {
    if (
      typeof window !== "undefined" &&
      window.history.state?.cxPayOverlay === "gateway"
    ) {
      window.history.back();
      return;
    }
    cancelGatewayRecord(gatewaySession);
  }

  async function handleSubmitUtr(e: React.FormEvent) {
    e.preventDefault();
    if (!gatewaySession) return;
    const cleanUtr = utrInput.replace(/\D/g, "");
    if (cleanUtr.length !== 12) {
      setLocalError(
        "Please enter the exact 12-digit UPI Reference / UTR number from your UPI app payment receipt."
      );
      return;
    }
    setLocalError(null);
    setSubmittingUtr(true);
    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_utr",
          gatewayOrderId: gatewaySession.gatewayOrderId,
          utr: cleanUtr,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLocalError(data.error || "Unable to verify UTR number.");
        return;
      }
      setLiveStatus("PENDING_VERIFICATION");
      triggerOrderCompletion(gatewaySession);
    } catch {
      setLocalError("Network error while submitting UTR.");
    } finally {
      setSubmittingUtr(false);
    }
  }

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const displayError = localError || error;
  const activeDeepLink = gatewaySession
    ? buildUpiAppDeepLink(
        gatewaySession.upiUri,
        gatewaySession.upiApp,
        platform
      )
    : "";

  return (
    <div className="mx-auto w-full flex-1 max-w-5xl 2xl:max-w-6xl px-3 py-3 sm:px-5 sm:py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
      {/* Step + Security Header */}
      <div className="mb-3.5 sm:mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-xs">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Step 3 of 3
          </p>
          <h1 className="text-lg sm:text-xl font-extrabold text-[#141728]">
            Payments
          </h1>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-extrabold text-emerald-700 ring-1 ring-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            100% Secure
          </span>
          <div className="rounded-xl bg-slate-100 px-3 py-1.5 text-right">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Total Amount
            </p>
            <p className="text-sm sm:text-base font-extrabold text-[#141728]">
              ₹{total}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:gap-6 lg:grid-cols-12">
        {/* Left: Recommended + UPI Accordion + Cash */}
        <div className="space-y-4 lg:col-span-7">
          {allowUpiPayment && (
            <>
              {/* Dynamic Recommended for You */}
              <div className="overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-br from-slate-50 to-white p-3.5 sm:p-4 shadow-xs">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                  <ThumbsUp className="h-3.5 w-3.5 text-[#F96D2F]" />
                  <span>Recommended for You</span>
                  {loadingRecommendation && (
                    <Loader2 className="h-3 w-3 animate-spin text-slate-400" />
                  )}
                </div>

                <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <UpiBrandLogo app={recommendedApp.id} size="md" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm sm:text-base font-extrabold text-[#141728]">
                            {recommendedApp.name}
                          </p>
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 ring-1 ring-amber-200/80">
                            <Sparkles className="h-2.5 w-2.5 text-[#F96D2F]" />
                            {recommendedApp.reasonTag}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {recommendedApp.offerUnlocked &&
                          recommendedApp.campaignSubtitle
                            ? recommendedApp.campaignSubtitle
                            : recommendedApp.tagline}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        recommendedApp.healthStatus === "OPTIMAL"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {recommendedApp.healthStatus === "OPTIMAL"
                        ? "Instant"
                        : "Slower right now"}
                    </span>
                  </div>

                  {!recommendedApp.offerUnlocked &&
                    recommendedApp.amountToUnlock > 0 &&
                    recommendedApp.badgeText && (
                      <div className="mt-2.5 rounded-xl bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-amber-900">
                        Add ₹{Math.ceil(recommendedApp.amountToUnlock)} more to
                        unlock <strong>{recommendedApp.badgeText}</strong> on{" "}
                        {recommendedApp.name}
                      </div>
                    )}

                  <button
                    type="button"
                    disabled={initiating || loading || items.length === 0}
                    onClick={() => startUpiGateway(recommendedApp.id)}
                    className="mt-3.5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FFC200] text-sm sm:text-base font-extrabold text-[#141728] shadow-xs transition hover:bg-[#F5B700] active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                  >
                    {initiating && selectedApp === recommendedApp.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Lock className="h-4 w-4" />
                    )}
                    <span>
                      Pay ₹{total} with {recommendedApp.name}
                    </span>
                  </button>
                </div>
              </div>

              {/* UPI Accordion Card */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <button
                  type="button"
                  onClick={() => setSection("UPI")}
                  className="flex min-h-[56px] w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-slate-50/70 cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Smartphone className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm sm:text-base font-extrabold text-[#141728]">
                        UPI
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {platform !== "desktop"
                          ? "Direct app redirect • "
                          : "Scan QR or UPI ID • "}
                        {topPicks.map((a) => a.id).join(", ")}
                      </p>
                    </div>
                  </div>
                  {section === "UPI" ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>

                {section === "UPI" && (
                  <div className="divide-y divide-slate-100 border-t border-slate-100">
                    {topPicks.map((app) => {
                      const isSelected = selectedApp === app.id;
                      return (
                        <div
                          key={app.id}
                          className={`px-4 py-3 transition ${
                            isSelected
                              ? "bg-[#FFF9F6]"
                              : "bg-white hover:bg-slate-50/60"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              userPickedAppRef.current = true;
                              setSelectedApp(app.id);
                              setLocalError(null);
                            }}
                            className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                                  isSelected
                                    ? "border-[#2874F0]"
                                    : "border-slate-300"
                                }`}
                              >
                                {isSelected && (
                                  <span className="h-2.5 w-2.5 rounded-full bg-[#2874F0]" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="text-sm font-bold text-[#141728]">
                                    {app.name}
                                  </p>
                                  {app.offerUnlocked && app.badgeText && (
                                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                                      {app.badgeText}
                                    </span>
                                  )}
                                  {!app.offerUnlocked && app.isLastUsed && (
                                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                                      Last Used
                                    </span>
                                  )}
                                  {app.healthStatus !== "OPTIMAL" && (
                                    <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">
                                      Low Success ({app.successRatePercent}%)
                                    </span>
                                  )}
                                </div>
                                {isSelected ? (
                                  <p className="text-xs text-slate-500">
                                    {app.offerUnlocked && app.campaignSubtitle
                                      ? app.campaignSubtitle
                                      : app.tagline}
                                  </p>
                                ) : (
                                  app.amountToUnlock > 0 &&
                                  app.badgeText && (
                                    <p className="text-[11px] font-semibold text-amber-700">
                                      Add ₹{Math.ceil(app.amountToUnlock)} for{" "}
                                      {app.badgeText}
                                    </p>
                                  )
                                )}
                              </div>
                            </div>

                            <UpiBrandLogo app={app.id} size="sm" />
                          </button>

                          {isSelected && (
                            <div className="mt-3 pl-8 space-y-2.5">
                              <button
                                type="button"
                                disabled={
                                  initiating || loading || items.length === 0
                                }
                                onClick={() => startUpiGateway(app.id)}
                                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FFC200] text-sm font-extrabold text-[#141728] shadow-xs transition hover:bg-[#F5B700] active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                              >
                                {initiating ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <Lock className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  {platform !== "desktop"
                                    ? `Pay ₹${total} via ${app.id}`
                                    : `Pay ₹${total}`}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {/* Pay via UPI ID (Collect Request) */}
                    <div className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => {
                          setLocalError(null);
                          setCollectInputOpen((v) => !v);
                        }}
                        className="flex min-h-[44px] w-full items-center justify-between text-left cursor-pointer"
                      >
                        <div className="pl-8">
                          <p className="text-sm font-bold text-[#141728]">
                            Your UPI ID (Collect Request)
                          </p>
                          <p className="text-xs text-slate-500">
                            Enter your UPI ID (e.g. name@okaxis) &amp; approve on
                            phone
                          </p>
                        </div>
                        {collectInputOpen ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                        )}
                      </button>

                      {collectInputOpen && (
                        <div className="mt-3 pl-8 space-y-2.5">
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={inlineUpiId}
                              onChange={(e) => setInlineUpiId(e.target.value)}
                              placeholder="e.g. yourname@okicici or 9876543210@ybl"
                              className="h-11 flex-1 rounded-xl border border-slate-200 px-3 text-sm font-semibold text-[#141728] outline-none focus:border-[#2874F0]"
                            />
                            <button
                              type="button"
                              disabled={
                                initiating || loading || !inlineUpiId.trim()
                              }
                              onClick={() =>
                                startUpiGateway(selectedApp, inlineUpiId)
                              }
                              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-[#FFC200] px-4 text-xs sm:text-sm font-extrabold text-[#141728] shadow-xs transition hover:bg-[#F5B700] disabled:opacity-50 cursor-pointer shrink-0"
                            >
                              {initiating ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Lock className="h-3.5 w-3.5" />
                              )}
                              <span>Verify &amp; Pay ₹{total}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Pay with other UPI Apps */}
                    <button
                      type="button"
                      onClick={openAllAppsModal}
                      className="flex min-h-[52px] w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-slate-50 cursor-pointer"
                    >
                      <div className="pl-8">
                        <p className="text-sm font-bold text-[#2874F0]">
                          Pay with other UPI Apps
                        </p>
                        <p className="text-xs text-slate-500">
                          Amazon Pay, CRED, custom UPI ID or Scan QR
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <UpiBrandLogo app="OTHER" size="sm" />
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </div>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {allowCashPayment && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <button
                type="button"
                onClick={() => {
                  setSection("CASH");
                  setLocalError(null);
                }}
                className="flex min-h-[56px] w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-slate-50/70 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Banknote className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm sm:text-base font-extrabold text-[#141728]">
                      Cash on Counter
                    </p>
                    <p className="text-xs text-slate-500">
                      Pay ₹{total} cash when collecting your meal
                    </p>
                  </div>
                </div>
                {section === "CASH" ? (
                  <ChevronUp className="h-4 w-4 text-slate-400" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-400" />
                )}
              </button>

              {section === "CASH" && (
                <div className="border-t border-slate-100 bg-emerald-50/40 p-4 space-y-3">
                  <p className="text-xs sm:text-sm font-semibold text-emerald-900">
                    Your order will be sent straight to the kitchen queue. Pay ₹
                    {total} in cash at the counter before collecting your food.
                  </p>
                  <Button
                    size="lg"
                    isLoading={loading}
                    onClick={() => onPayNow("CASH")}
                    className="w-full h-12 text-sm sm:text-base"
                  >
                    <Banknote className="h-4 w-4" />
                    <span>Confirm Order • Pay ₹{total} Cash</span>
                  </Button>
                </div>
              )}
            </div>
          )}

          {displayError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-700">
              {displayError}
            </div>
          )}
        </div>

        {/* Right: Dark Navy Order Summary */}
        <div className="lg:col-span-5">
          <div className="sticky top-20 rounded-2xl bg-[#141728] p-5 sm:p-6 text-white shadow-xl">
            <p className="text-xs font-semibold text-slate-400">{branchName}</p>
            <h2 className="mt-1 text-lg font-extrabold text-white">
              Order Summary
            </h2>

            <div className="mt-4 sm:mt-5 space-y-3 border-t border-white/10 pt-4 text-sm">
              {items.map(({ menuItem, quantity }) => (
                <div
                  key={menuItem.id}
                  className="flex items-center justify-between gap-2"
                >
                  <span className="text-slate-300">
                    {menuItem.name} × {quantity}
                  </span>
                  <span className="font-bold text-white">
                    ₹{menuItem.price * quantity}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 sm:mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
              <div className="flex justify-between text-slate-400">
                <span>Subtotal</span>
                <span className="text-slate-200">₹{subtotal}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>GST ({gstPercent}%)</span>
                <span className="text-slate-200">₹{gst}</span>
              </div>
              {packaging > 0 && (
                <div className="flex justify-between text-slate-400">
                  <span>Packaging Charge</span>
                  <span className="text-slate-200">₹{packaging}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-white/10 pt-3 text-lg font-extrabold">
                <span>
                  {section === "CASH" ? "Cash Due at Counter" : "Total Payable"}
                </span>
                <span className="text-[#F96D2F]">₹{total}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Sheet Modal: All UPI Apps + Custom UPI ID */}
      {allAppsOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 backdrop-blur-xs">
          <div className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#141728]">
                All UPI apps
              </h3>
              <button
                type="button"
                onClick={closeAllAppsModal}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="Close all UPI apps"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 sm:grid-cols-4 gap-2.5 sm:gap-3">
              {rankedAllApps.map((app) => {
                const active = selectedApp === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      userPickedAppRef.current = true;
                      setSelectedApp(app.id);
                    }}
                    className={`relative flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl border p-2.5 text-center transition cursor-pointer ${
                      active
                        ? "border-[#2874F0] bg-blue-50/50 ring-2 ring-[#2874F0]/20"
                        : "border-slate-100 hover:border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {app.rank === 1 && (
                      <span className="absolute -top-2 rounded-full bg-[#F96D2F] px-1.5 py-0.5 text-[9px] font-extrabold text-white">
                        #1 Pick
                      </span>
                    )}
                    <UpiBrandLogo app={app.id} size="md" />
                    <span className="truncate w-full text-xs font-bold text-[#141728]">
                      {app.id}
                    </span>
                    {app.offerUnlocked && app.badgeText && (
                      <span className="truncate w-full text-[9px] font-extrabold text-emerald-700">
                        {app.badgeText}
                      </span>
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => startUpiGateway(selectedApp)}
                className="flex min-h-[84px] flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-100 p-2.5 text-center transition hover:border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                <UpiBrandLogo app="OTHER" size="md" />
                <span className="text-xs font-bold text-[#141728]">QR Pay</span>
              </button>
            </div>

            <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Or Pay via UPI ID
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g. yourname@okaxis or phone@naviaxis"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm font-semibold text-[#141728] outline-none focus:border-[#2874F0]"
              />
              {localError && (
                <p className="text-xs font-semibold text-rose-600">
                  {localError}
                </p>
              )}
              <button
                type="button"
                disabled={initiating || loading}
                onClick={() => startUpiGateway(selectedApp, upiId)}
                className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FFC200] text-sm sm:text-base font-extrabold text-[#141728] shadow-xs transition hover:bg-[#F5B700] cursor-pointer"
              >
                {initiating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                <span>Pay ₹{total} with {selectedApp}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real-World UPI Gateway Redirect / QR / Verification Screen */}
      {gatewaySession && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4 backdrop-blur-xs">
          <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl">
            {redirectingApp ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <Loader2 className="h-16 w-16 animate-spin text-[#2874F0]/30" />
                  <div className="absolute">
                    <UpiBrandLogo app={redirectingApp} size="md" />
                  </div>
                </div>
                <p className="mt-5 text-base font-extrabold text-[#141728]">
                  Redirecting to {redirectingApp}...
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Please do not press back or close this window
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <UpiBrandLogo
                      app={(gatewaySession.upiApp as UpiAppId) || "Navi"}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm sm:text-base font-extrabold text-[#141728]">
                        {platform === "desktop" &&
                        gatewaySession.mode !== "COLLECT"
                          ? "Scan QR and Pay"
                          : `${gatewaySession.upiApp} • UPI Checkout`}
                      </p>
                      <p className="truncate font-mono text-[11px] text-slate-500">
                        Ref: {gatewaySession.gatewayOrderId}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={cancelGateway}
                    disabled={loading || submittingUtr}
                    className="rounded-full p-2 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
                    aria-label="Cancel payment"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-4 sm:p-5 text-center space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      Paying to {gatewaySession.payeeName || "CanteenX"} •{" "}
                      {gatewaySession.branchName}
                    </p>
                    <p className="mt-1 text-3xl font-black text-[#141728]">
                      ₹{gatewaySession.amount.toFixed(2)}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-slate-400">
                      UPI ID: {gatewaySession.merchantVpa}
                    </p>
                  </div>

                  {gatewaySession.isConfiguredMerchant === false && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-left text-xs font-semibold text-amber-900">
                      Merchant UPI ID is still set to the default placeholder (
                      <span className="font-mono">{gatewaySession.merchantVpa}</span>
                      ). Ask Admin to set a real Merchant UPI ID in System Settings or Canteen Settings to accept live payments.
                    </div>
                  )}

                  {/* Live Gateway Status + Countdown Pill */}
                  <div className="flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/60 px-3.5 py-2 text-xs font-bold text-indigo-950">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>
                        {liveStatus === "AUTHORIZED" ||
                        liveStatus === "VERIFIED"
                          ? "Payment Verified by Gateway"
                          : "Listening for payment confirmation..."}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-indigo-700">
                      <Clock className="h-3.5 w-3.5" />
                      {formatCountdown(secondsRemaining)}
                    </span>
                  </div>

                  {gatewaySession.mode === "COLLECT" &&
                  gatewaySession.upiId ? (
                    <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                        <Smartphone className="h-6 w-6 animate-pulse" />
                      </div>
                      <p className="text-sm font-extrabold text-[#141728]">
                        Collect Request Ready
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Open your UPI app for{" "}
                        <strong className="font-mono text-[#141728]">
                          {gatewaySession.upiId}
                        </strong>{" "}
                        and approve ₹{gatewaySession.amount.toFixed(2)} with
                        your UPI PIN.
                      </p>
                      <a
                        href={activeDeepLink}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#141728] px-4 text-xs font-bold text-white transition hover:bg-[#242945]"
                      >
                        <span>Open UPI App</span>
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  ) : platform !== "desktop" && !showQrOnMobile ? (
                    /* Mobile Direct UPI App Redirect Panel */
                    <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                      {intentLaunched && (
                        <div className="w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                          {gatewaySession.upiApp} launch requested. Complete
                          payment in {gatewaySession.upiApp} and return here.
                        </div>
                      )}

                      <a
                        href={activeDeepLink}
                        onClick={() => setIntentLaunched(true)}
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#141728] px-4 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#232844]"
                      >
                        <UpiBrandLogo
                          app={(gatewaySession.upiApp as UpiAppId) || "Navi"}
                          size="sm"
                        />
                        <span>Open {gatewaySession.upiApp} to Pay</span>
                        <ExternalLink className="h-4 w-4 text-[#FF8749]" />
                      </a>

                      <div className="flex flex-wrap items-center justify-center gap-2 w-full">
                        <a
                          href={gatewaySession.upiUri}
                          onClick={() => setIntentLaunched(true)}
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <span>Any UPI App</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => setShowQrOnMobile(true)}
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <QrCode className="h-3.5 w-3.5 text-[#F96D2F]" />
                          <span>Show QR Code</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Desktop Scan QR and Pay + Mobile QR fallback */
                    <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                      <QrMatrix
                        seedText={gatewaySession.upiUri}
                        className="h-44 w-44 sm:h-48 sm:w-48 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs"
                        ariaLabel={`UPI QR for ${gatewaySession.upiApp}`}
                      />

                      <div className="flex items-center justify-center gap-2">
                        {(["GPay", "PhonePe", "Paytm", "BHIM", "Navi"] as UpiAppId[]).map(
                          (badgeApp) => (
                            <UpiBrandLogo
                              key={badgeApp}
                              app={badgeApp}
                              size="sm"
                            />
                          )
                        )}
                      </div>

                      <p className="text-xs font-semibold text-slate-600">
                        {platform === "desktop"
                          ? `Scan with any UPI app on your phone (₹${gatewaySession.amount.toFixed(2)} auto-filled)`
                          : `Scan QR or tap below to launch ${gatewaySession.upiApp}`}
                      </p>

                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {platform !== "desktop" && (
                          <button
                            type="button"
                            onClick={() => setShowQrOnMobile(false)}
                            className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#141728] px-3 text-xs font-bold text-white cursor-pointer"
                          >
                            <Smartphone className="h-3.5 w-3.5" />
                            <span>Open {gatewaySession.upiApp}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard
                              ?.writeText(gatewaySession.upiUri)
                              .then(() => {
                                setCopiedUri(true);
                                setTimeout(() => setCopiedUri(false), 1800);
                              })
                              .catch(() => {});
                          }}
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>
                            {copiedUri ? "Copied Link" : "Copy UPI Link"}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {gatewaySession.razorpay ? (
                    <button
                      type="button"
                      onClick={() => openRazorpayModal(gatewaySession)}
                      className="h-11 w-full rounded-xl bg-[#FFC200] text-sm font-extrabold text-[#141728] hover:bg-[#F5B700] cursor-pointer"
                    >
                      Open Secure Payment Gateway
                    </button>
                  ) : (
                    /* Direct Merchant UPI Verification: Require real 12-digit UTR (never bypassable without payment) */
                    <form
                      onSubmit={handleSubmitUtr}
                      className="rounded-2xl border border-slate-200 bg-white p-3.5 text-left space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="upi-utr-input"
                          className="text-xs font-extrabold text-[#141728]"
                        >
                          Already paid? Enter 12-digit UTR / UPI Ref No.
                        </label>
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Find the 12-digit UPI Ref / UTR ID in your{" "}
                        {gatewaySession.upiApp} payment receipt. Counter staff
                        will verify it against received ₹
                        {gatewaySession.amount.toFixed(0)}.
                      </p>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="upi-utr-input"
                          type="text"
                          inputMode="numeric"
                          maxLength={12}
                          value={utrInput}
                          onChange={(e) =>
                            setUtrInput(e.target.value.replace(/\D/g, ""))
                          }
                          placeholder="12-digit UTR (e.g. 435612345678)"
                          className="h-11 flex-1 rounded-xl border border-slate-200 px-3 font-mono text-sm font-bold text-[#141728] outline-none focus:border-[#2874F0]"
                        />
                        <Button
                          type="submit"
                          size="lg"
                          isLoading={submittingUtr || loading}
                          disabled={utrInput.length !== 12}
                          className="h-11 bg-[#FFC200] text-[#141728] hover:bg-[#F5B700] shrink-0"
                        >
                          Verify UTR &amp; Order
                        </Button>
                      </div>
                    </form>
                  )}

                  {displayError && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                      {displayError}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={loading || submittingUtr}
                    onClick={cancelGateway}
                    className="w-full py-2 text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Cancel &amp; Choose Another App
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
