"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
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
import { QrMatrix } from "./QrMatrix";
import { UpiBrandLogo } from "./UpiBrandLogos";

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
  const [upiMode, setUpiMode] = useState<"INTENT" | "COLLECT">("INTENT");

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
  const [redirectingToDevice, setRedirectingToDevice] = useState(false);
  const [copiedUri, setCopiedUri] = useState(false);
  const [platform, setPlatform] = useState<DevicePlatform>("desktop");
  const [inlineUpiId, setInlineUpiId] = useState("");
  const [secondsRemaining, setSecondsRemaining] = useState(300);
  const [liveStatus, setLiveStatus] = useState<string>("INITIATED");
  const [intentLaunched, setIntentLaunched] = useState(false);
  const [showQrOnMobile, setShowQrOnMobile] = useState(false);
  const [utrInput, setUtrInput] = useState("");
  const [submittingUtr, setSubmittingUtr] = useState(false);

  const autoCompletedRef = useRef<string | null>(null);
  const initiatingLockRef = useRef(false);
  const onPayNowRef = useRef(onPayNow);
  onPayNowRef.current = onPayNow;
  const gatewaySessionRef = useRef<GatewaySession | null>(null);
  gatewaySessionRef.current = gatewaySession;

  const cancelGatewayRecord = useCallback((session: GatewaySession | null) => {
    setGatewaySession(null);
    setRedirectingToDevice(false);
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

  // Support Mobile Back / Browser Back closing Payment modal cleanly
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const overlay = event.state?.cxPayOverlay as string | undefined;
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
      upiApp: session.upiApp || "UPI",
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
      // Fallback: user can still tap the direct deep-link button in the sheet
    }
  }, []);

  // Briefly display redirecting screen while handing off to mobile OS UPI chooser
  useEffect(() => {
    if (!redirectingToDevice) return;
    const timer = setTimeout(() => {
      setRedirectingToDevice(false);
    }, 650);
    return () => clearTimeout(timer);
  }, [redirectingToDevice]);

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

  async function startUpiGateway(mode: "INTENT" | "COLLECT", customUpi?: string) {
    if (initiatingLockRef.current || items.length === 0) return;
    setLocalError(null);

    const trimmedUpi = (customUpi ?? "").trim();
    if (mode === "COLLECT") {
      if (!trimmedUpi || !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(trimmedUpi)) {
        setLocalError("Please enter a valid UPI ID (e.g. yourname@okaxis).");
        return;
      }
    }

    initiatingLockRef.current = true;
    setInitiating(true);
    setIntentLaunched(false);
    setShowQrOnMobile(false);
    setUtrInput("");
    setLiveStatus("INITIATED");
    autoCompletedRef.current = null;

    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "initiate",
          branchId,
          tableId: orderType === "DINE_IN" && tableId ? tableId : undefined,
          orderType,
          upiApp: "UPI",
          upiId: mode === "COLLECT" ? trimmedUpi : undefined,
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
      setGatewaySession(nextSession);

      if (typeof window !== "undefined") {
        const currentState = window.history.state || {};
        window.history.pushState(
          { ...currentState, cxPayOverlay: "gateway" },
          "",
          window.location.href
        );
      }

      if (nextSession.razorpay) {
        await openRazorpayModal(nextSession);
      } else if (platform !== "desktop" && nextSession.mode !== "COLLECT") {
        const deepLink = buildUpiAppDeepLink(
          nextSession.upiUri,
          "UPI",
          platform
        );
        setRedirectingToDevice(true);
        setIntentLaunched(true);
        launchExternalDeepLink(deepLink);
      } else {
        setRedirectingToDevice(false);
      }
    } catch {
      setLocalError("Network error while connecting to UPI gateway.");
    } finally {
      initiatingLockRef.current = false;
      setInitiating(false);
    }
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
    ? buildUpiAppDeepLink(gatewaySession.upiUri, "UPI", platform)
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
        {/* Left: Flipkart / Amazon style UPI + Cash */}
        <div className="space-y-4 lg:col-span-7">
          {allowUpiPayment && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
              <button
                type="button"
                onClick={() => {
                  setSection("UPI");
                  setLocalError(null);
                }}
                className="flex min-h-[56px] w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-slate-50/70 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                    <Smartphone className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm sm:text-base font-extrabold text-[#141728]">
                        UPI
                      </p>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                        {platform !== "desktop" ? "Installed Apps" : "Instant QR"}
                      </span>
                    </div>
                    <p className="truncate text-xs text-slate-500">
                      {platform !== "desktop"
                        ? "Pay directly with any UPI app installed on your phone"
                        : "Scan live UPI QR or pay using your UPI ID"}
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
                  {/* Option 1: Universal Mobile UPI App Chooser / Desktop QR */}
                  <div
                    className={`px-4 py-3.5 transition ${
                      upiMode === "INTENT"
                        ? "bg-[#FFF9F6]"
                        : "bg-white hover:bg-slate-50/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setUpiMode("INTENT");
                        setLocalError(null);
                      }}
                      className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                            upiMode === "INTENT"
                              ? "border-[#2874F0]"
                              : "border-slate-300"
                          }`}
                        >
                          {upiMode === "INTENT" && (
                            <span className="h-2.5 w-2.5 rounded-full bg-[#2874F0]" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-sm font-extrabold text-[#141728]">
                              {platform !== "desktop"
                                ? "Pay by any UPI App"
                                : "Scan & Pay with any UPI App"}
                            </p>
                            <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                              Recommended
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                            {platform === "android"
                              ? "Opens your phone's UPI app chooser — only UPI apps installed on your device will appear."
                              : platform === "ios"
                              ? "Redirects directly to an installed UPI app on your iPhone, with QR & UPI ID fallback."
                              : "Generate a live UPI QR code and scan it from any UPI app on your mobile phone."}
                          </p>
                        </div>
                      </div>
                      <UpiBrandLogo app="OTHER" size="sm" />
                    </button>

                    {upiMode === "INTENT" && (
                      <div className="mt-3 pl-8">
                        <button
                          type="button"
                          disabled={
                            initiating || loading || items.length === 0
                          }
                          onClick={() => startUpiGateway("INTENT")}
                          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FFC200] text-sm sm:text-base font-extrabold text-[#141728] shadow-xs transition hover:bg-[#F5B700] active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                        >
                          {initiating ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Lock className="h-4 w-4" />
                          )}
                          <span>
                            {platform !== "desktop"
                              ? `Pay ₹${total} via UPI App`
                              : `Show UPI QR & Pay ₹${total}`}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Option 2: Add New UPI ID (Collect Request) */}
                  <div
                    className={`px-4 py-3.5 transition ${
                      upiMode === "COLLECT"
                        ? "bg-[#FFF9F6]"
                        : "bg-white hover:bg-slate-50/60"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setUpiMode("COLLECT");
                        setLocalError(null);
                      }}
                      className="flex min-h-[44px] w-full items-center justify-between gap-3 text-left cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                            upiMode === "COLLECT"
                              ? "border-[#2874F0]"
                              : "border-slate-300"
                          }`}
                        >
                          {upiMode === "COLLECT" && (
                            <span className="h-2.5 w-2.5 rounded-full bg-[#2874F0]" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#141728]">
                            Add New UPI ID
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Enter your UPI ID (e.g. yourname@okaxis) &amp;
                            approve on your phone
                          </p>
                        </div>
                      </div>
                    </button>

                    {upiMode === "COLLECT" && (
                      <div className="mt-3 pl-8 space-y-2.5">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={inlineUpiId}
                            onChange={(e) => setInlineUpiId(e.target.value)}
                            placeholder="e.g. yourname@okicici or 9876543210@ybl"
                            className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#141728] outline-none focus:border-[#2874F0]"
                          />
                          <button
                            type="button"
                            disabled={
                              initiating || loading || !inlineUpiId.trim()
                            }
                            onClick={() =>
                              startUpiGateway("COLLECT", inlineUpiId)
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
                </div>
              )}
            </div>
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

      {/* Real-World UPI Redirect / QR / Verification Screen */}
      {gatewaySession && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4 backdrop-blur-xs">
          <div className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl">
            {redirectingToDevice ? (
              <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
                <div className="relative flex h-16 w-16 items-center justify-center">
                  <Loader2 className="h-16 w-16 animate-spin text-[#2874F0]/30" />
                  <div className="absolute">
                    <UpiBrandLogo app="OTHER" size="md" />
                  </div>
                </div>
                <p className="mt-5 text-base font-extrabold text-[#141728]">
                  Opening your UPI apps...
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Choose any UPI app installed on your phone to pay ₹
                  {gatewaySession.amount.toFixed(0)}
                </p>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <UpiBrandLogo app="OTHER" size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm sm:text-base font-extrabold text-[#141728]">
                        {platform === "desktop" &&
                        gatewaySession.mode !== "COLLECT"
                          ? "Scan QR and Pay"
                          : gatewaySession.mode === "COLLECT"
                          ? "Approve UPI Request"
                          : "Pay via Installed UPI App"}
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
                      ). Ask Admin to set a real Merchant UPI ID in System
                      Settings or Canteen Settings to accept live payments.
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
                          : "Waiting for payment confirmation..."}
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
                      {platform !== "desktop" && (
                        <a
                          href={activeDeepLink}
                          onClick={() => setIntentLaunched(true)}
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#141728] px-4 text-xs font-bold text-white transition hover:bg-[#242945]"
                        >
                          <span>Open Installed UPI App</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  ) : platform !== "desktop" && !showQrOnMobile ? (
                    /* Mobile OS Installed UPI App Chooser Redirect Panel */
                    <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                      {intentLaunched && (
                        <div className="w-full rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                          UPI app chooser opened. Complete ₹
                          {gatewaySession.amount.toFixed(0)} payment in your
                          chosen UPI app and return here.
                        </div>
                      )}

                      <a
                        href={activeDeepLink}
                        onClick={() => setIntentLaunched(true)}
                        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FFC200] px-4 text-sm font-extrabold text-[#141728] shadow-sm transition hover:bg-[#F5B700]"
                      >
                        <Smartphone className="h-4 w-4" />
                        <span>
                          Open Installed UPI App • ₹
                          {gatewaySession.amount.toFixed(0)}
                        </span>
                        <ExternalLink className="h-4 w-4" />
                      </a>

                      <p className="text-[11px] text-slate-500">
                        {platform === "android"
                          ? "Android will display only the UPI apps downloaded on your phone."
                          : "If Safari does not launch an app automatically, use Show QR Code below or pay via UPI ID."}
                      </p>

                      <div className="flex flex-wrap items-center justify-center gap-2 w-full">
                        <button
                          type="button"
                          onClick={() => setShowQrOnMobile(true)}
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <QrCode className="h-3.5 w-3.5 text-[#F96D2F]" />
                          <span>Show QR Code</span>
                        </button>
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
                          className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          <span>
                            {copiedUri ? "Copied Link" : "Copy UPI Link"}
                          </span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Desktop Scan QR and Pay + Mobile QR fallback */
                    <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                      <QrMatrix
                        seedText={gatewaySession.upiUri}
                        className="h-44 w-44 sm:h-48 sm:w-48 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs"
                        ariaLabel="UPI Payment QR Code"
                      />

                      <p className="text-xs font-semibold text-slate-600">
                        {platform === "desktop"
                          ? `Scan with any UPI app on your phone (₹${gatewaySession.amount.toFixed(2)} auto-filled)`
                          : "Scan with any UPI app or tap below to open your phone's UPI apps"}
                      </p>

                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {platform !== "desktop" && (
                          <button
                            type="button"
                            onClick={() => setShowQrOnMobile(false)}
                            className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#141728] px-3 text-xs font-bold text-white cursor-pointer"
                          >
                            <Smartphone className="h-3.5 w-3.5" />
                            <span>Open UPI App</span>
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
                        Find the 12-digit UPI Ref / UTR ID in your UPI app
                        payment receipt. Counter staff will verify it against
                        received ₹{gatewaySession.amount.toFixed(0)}.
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
                    Cancel &amp; Change Payment Method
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
