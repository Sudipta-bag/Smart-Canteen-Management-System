"use client";

import React, { useEffect, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  Loader2,
  Lock,
  ShieldCheck,
  Smartphone,
  ThumbsUp,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { CartItem } from "@/types/menu";
import { PaymentMethod } from "@/types/order";
import { QrMatrix } from "./QrMatrix";
import {
  UPI_APPS_CATALOG,
  UpiAppId,
  UpiBrandLogo,
} from "./UpiBrandLogos";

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
  status: string;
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

  useEffect(() => {
    if (!redirectingApp) return;
    const timer = setTimeout(() => setRedirectingApp(null), 650);
    return () => clearTimeout(timer);
  }, [redirectingApp]);

  const subtotal = items.reduce(
    (sum, item) => sum + item.menuItem.price * item.quantity,
    0
  );
  const gst = Math.round((subtotal * gstPercent) / 100);
  const packaging =
    orderType === "TAKEAWAY" ? Math.round(Math.max(0, packagingCharge)) : 0;
  const total = subtotal + gst + packaging;

  const featuredApps = UPI_APPS_CATALOG.filter((a) => a.featured);

  async function startUpiGateway(app: UpiAppId, customUpi?: string) {
    setLocalError(null);
    const trimmedUpi = (customUpi ?? upiId).trim();
    if (trimmedUpi && !/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(trimmedUpi)) {
      setLocalError(
        "Please enter a valid UPI ID (e.g. yourname@okaxis) or leave it blank."
      );
      return;
    }

    setInitiating(true);
    try {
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

      setAllAppsOpen(false);
      setSelectedApp(app);
      setGatewaySession(data.payment);
      setRedirectingApp(app);
    } catch {
      setLocalError("Network error while connecting to UPI gateway.");
    } finally {
      setInitiating(false);
    }
  }

  async function cancelGateway() {
    const current = gatewaySession;
    setGatewaySession(null);
    setRedirectingApp(null);
    if (current?.gatewayOrderId) {
      fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "cancel",
          gatewayOrderId: current.gatewayOrderId,
        }),
      }).catch(() => {});
    }
  }

  function handleConfirmUpiAuthorized() {
    if (!gatewaySession) return;
    onPayNow("UPI", {
      gatewayOrderId: gatewaySession.gatewayOrderId,
      upiApp: gatewaySession.upiApp,
      upiId: gatewaySession.upiId || undefined,
    });
  }

  const displayError = localError || error;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Flipkart / Swiggy Style Step + Security Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Step 3 of 3
          </p>
          <h1 className="text-lg sm:text-xl font-extrabold text-[#141728]">
            Payments
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700 ring-1 ring-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% Secure
          </span>
          <div className="rounded-xl bg-slate-100 px-3 py-1.5 text-right">
            <p className="text-[10px] font-bold uppercase text-slate-400">
              Total Amount
            </p>
            <p className="text-sm font-extrabold text-[#141728]">₹{total}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Recommended + UPI Accordion + Cash */}
        <div className="space-y-4 lg:col-span-7">
          {allowUpiPayment && (
            <>
              {/* Recommended for You: Navi 1-Tap Pay */}
              <div className="overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-br from-slate-50 to-white p-4 shadow-xs">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
              <ThumbsUp className="h-3.5 w-3.5 text-[#F96D2F]" />
              <span>Recommended for You</span>
            </div>

            <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <UpiBrandLogo app="Navi" size="md" />
                  <div>
                    <p className="text-sm font-extrabold text-[#141728]">
                      Navi UPI
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Fast 1-tap verified UPI checkout
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                  Instant
                </span>
              </div>

              <button
                type="button"
                disabled={initiating || loading}
                onClick={() => startUpiGateway("Navi")}
                className="mt-3.5 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FFC200] text-sm font-extrabold text-[#141728] shadow-xs transition hover:bg-[#F5B700] disabled:opacity-60 cursor-pointer"
              >
                {initiating && selectedApp === "Navi" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>Pay ₹{total}</span>
              </button>
            </div>
          </div>

          {/* UPI Accordion Card */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <button
              type="button"
              onClick={() => setSection("UPI")}
              className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-slate-50/70 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Smartphone className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-[#141728]">UPI</p>
                  <p className="text-xs text-slate-500">
                    Pay by any UPI app • Navi, GPay, PhonePe, BHIM, Paytm
                  </p>
                </div>
              </div>
              {section === "UPI" ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {section === "UPI" && (
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {featuredApps.map((app) => {
                  const isSelected = selectedApp === app.id;
                  return (
                    <div
                      key={app.id}
                      className={`px-4 py-3 transition ${
                        isSelected ? "bg-[#FFF9F6]" : "bg-white hover:bg-slate-50/60"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedApp(app.id);
                          setLocalError(null);
                        }}
                        className="flex w-full items-center justify-between gap-3 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-4.5 w-4.5 items-center justify-center rounded-full border-2 ${
                              isSelected
                                ? "border-[#2874F0]"
                                : "border-slate-300"
                            }`}
                          >
                            {isSelected && (
                              <span className="h-2.5 w-2.5 rounded-full bg-[#2874F0]" />
                            )}
                          </span>
                          <div>
                            <p className="text-sm font-bold text-[#141728]">
                              {app.name}
                            </p>
                            {isSelected && (
                              <p className="text-[11px] text-slate-500">
                                {app.tagline}
                              </p>
                            )}
                          </div>
                        </div>

                        <UpiBrandLogo app={app.id} size="sm" />
                      </button>

                      {isSelected && (
                        <div className="mt-3 pl-7 space-y-2.5">
                          <button
                            type="button"
                            disabled={initiating || loading}
                            onClick={() => startUpiGateway(app.id)}
                            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#FFC200] text-sm font-extrabold text-[#141728] shadow-xs transition hover:bg-[#F5B700] disabled:opacity-60 cursor-pointer"
                          >
                            {initiating ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Lock className="h-3.5 w-3.5" />
                            )}
                            <span>Pay ₹{total}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Pay with other UPI Apps */}
                <button
                  type="button"
                  onClick={() => {
                    setLocalError(null);
                    setAllAppsOpen(true);
                  }}
                  className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-slate-50 cursor-pointer"
                >
                  <div className="pl-7">
                    <p className="text-sm font-bold text-[#2874F0]">
                      Pay with other UPI Apps
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Amazon Pay, CRED, custom UPI ID or Scan QR
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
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
              className="flex w-full items-center justify-between px-4 py-3.5 text-left transition hover:bg-slate-50/70 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <Banknote className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-[#141728]">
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
                <p className="text-xs font-semibold text-emerald-900">
                  Your order will be sent straight to the kitchen queue. Pay ₹{total} in cash at the counter before collecting your food.
                </p>
                <Button
                  size="lg"
                  isLoading={loading}
                  onClick={() => onPayNow("CASH")}
                  className="w-full h-11"
                >
                  <Banknote className="h-4 w-4" />
                  <span>Confirm Order • Pay ₹{total} Cash</span>
                </Button>
              </div>
            )}
          </div>
          )}

          {displayError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {displayError}
            </div>
          )}
        </div>

        {/* Right: Dark Navy Order Summary */}
        <div className="lg:col-span-5">
          <div className="sticky top-20 rounded-2xl bg-[#141728] p-6 text-white shadow-xl">
            <p className="text-xs font-semibold text-slate-400">{branchName}</p>
            <h2 className="mt-1 text-lg font-extrabold text-white">
              Order Summary
            </h2>

            <div className="mt-5 space-y-3 border-t border-white/10 pt-4 text-sm">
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

            <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-sm">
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
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-extrabold text-[#141728]">
                All UPI apps
              </h3>
              <button
                type="button"
                onClick={() => setAllAppsOpen(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                aria-label="Close all UPI apps"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-4 gap-3">
              {UPI_APPS_CATALOG.map((app) => {
                const active = selectedApp === app.id;
                return (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setSelectedApp(app.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2.5 text-center transition cursor-pointer ${
                      active
                        ? "border-[#2874F0] bg-blue-50/50 ring-2 ring-[#2874F0]/20"
                        : "border-slate-100 hover:border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    <UpiBrandLogo app={app.id} size="lg" />
                    <span className="truncate w-full text-[11px] font-bold text-[#141728]">
                      {app.id}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => startUpiGateway(selectedApp)}
                className="flex flex-col items-center gap-1.5 rounded-2xl border border-slate-100 p-2.5 text-center transition hover:border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                <UpiBrandLogo app="OTHER" size="lg" />
                <span className="text-[11px] font-bold text-[#141728]">
                  QR Pay
                </span>
              </button>
            </div>

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Or Pay via UPI ID
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g. yourname@okaxis or phone@naviaxis"
                className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-semibold text-[#141728] outline-none focus:border-[#2874F0]"
              />
              {localError && (
                <p className="text-xs font-semibold text-rose-600">{localError}</p>
              )}
              <button
                type="button"
                disabled={initiating || loading}
                onClick={() => startUpiGateway(selectedApp, upiId)}
                className="mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FFC200] text-sm font-extrabold text-[#141728] shadow-xs transition hover:bg-[#F5B700] cursor-pointer"
              >
                {initiating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>Pay ₹{total} with {selectedApp}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Real-World UPI Gateway Redirect / Confirmation Screen */}
      {gatewaySession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl">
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
                  <div className="flex items-center gap-3">
                    <UpiBrandLogo
                      app={(gatewaySession.upiApp as UpiAppId) || "Navi"}
                      size="md"
                    />
                    <div>
                      <p className="text-sm font-extrabold text-[#141728]">
                        {gatewaySession.upiApp} • UPI Checkout
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        Ref: {gatewaySession.gatewayOrderId}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={cancelGateway}
                    disabled={loading}
                    className="rounded-full p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
                    aria-label="Cancel payment"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-5 text-center space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      Paying to {gatewaySession.payeeName || "CanteenX"} • {gatewaySession.branchName}
                    </p>
                    <p className="mt-1 text-3xl font-black text-[#141728]">
                      ₹{gatewaySession.amount.toFixed(2)}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                      UPI ID: {gatewaySession.merchantVpa}
                    </p>
                  </div>

                  {/* Live Scannable UPI Intent QR (Clean scanner only, auto-filled amount) */}
                  <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                    <QrMatrix
                      seedText={gatewaySession.upiUri}
                      className="h-48 w-48 rounded-2xl border border-slate-200 bg-white p-2 shadow-xs"
                      ariaLabel={`UPI QR for ${gatewaySession.upiApp}`}
                    />
                    <p className="mt-2.5 text-[11px] font-semibold text-slate-600">
                      Scan with {gatewaySession.upiApp} or any UPI app (₹{gatewaySession.amount.toFixed(2)} auto-filled)
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center justify-center gap-2">
                      <a
                        href={gatewaySession.upiUri}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#141728] px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-[#242945]"
                      >
                        <span>Open {gatewaySession.upiApp} App</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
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
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                        <span>{copiedUri ? "Copied Link" : "Copy UPI Link"}</span>
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                      {error}
                    </div>
                  )}

                  <div className="space-y-2 pt-1">
                    <Button
                      size="lg"
                      isLoading={loading}
                      onClick={handleConfirmUpiAuthorized}
                      className="w-full h-11 bg-[#FFC200] text-[#141728] hover:bg-[#F5B700]"
                    >
                      <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                      <span>Complete &amp; Verify ₹{gatewaySession.amount}</span>
                    </Button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={cancelGateway}
                      className="w-full py-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancel &amp; Choose Another App
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
