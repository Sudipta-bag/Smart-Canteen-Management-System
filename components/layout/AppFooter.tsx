"use client";

import React, { useEffect, useState } from "react";
import {
  FileText,
  Mail,
  Phone,
  RefreshCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { CanteenXLogo } from "@/components/canteenx/CanteenXLogo";
import { UniversityLogo } from "@/components/canteenx/UniversityLogo";
import { fetchJsonCached } from "@/lib/clientCache";
import { useHistoryOverlay } from "@/lib/useHistoryOverlay";

type LegalTab = "terms" | "privacy" | "refund";

interface AppFooterProps {
  compact?: boolean;
  showUniversityLogo?: boolean;
  reserveHelpDeskSpace?: boolean;
}

interface PublicBrandSettings {
  platformName: string;
  universityName: string;
  helpDeskEmail: string;
  helpDeskPhone: string;
}

const DEFAULT_BRAND: PublicBrandSettings = {
  platformName: "CanteenX",
  universityName: "The Neotia University",
  helpDeskEmail: "canteen.helpdesk@tnu.in",
  helpDeskPhone: "+91 33 7100 0000",
};

export function AppFooter({
  compact = false,
  showUniversityLogo = false,
  reserveHelpDeskSpace = false,
}: AppFooterProps) {
  const [brand, setBrand] = useState<PublicBrandSettings>(DEFAULT_BRAND);
  const [activeDoc, setActiveDoc] = useState<LegalTab | null>(null);
  const currentYear = new Date().getFullYear();

  useHistoryOverlay(Boolean(activeDoc), () => setActiveDoc(null), "legal-doc");

  useEffect(() => {
    let active = true;
    const loadBrand = () => {
      fetchJsonCached<{ settings?: Partial<PublicBrandSettings> }>(
        "/api/settings",
        30_000
      )
        .then((data) => {
          if (!active || !data?.settings) return;
          setBrand({
            platformName:
              data.settings.platformName || DEFAULT_BRAND.platformName,
            universityName:
              data.settings.universityName || DEFAULT_BRAND.universityName,
            helpDeskEmail:
              data.settings.helpDeskEmail || DEFAULT_BRAND.helpDeskEmail,
            helpDeskPhone:
              data.settings.helpDeskPhone || DEFAULT_BRAND.helpDeskPhone,
          });
        })
        .catch(() => {});
    };

    loadBrand();
    window.addEventListener("canteen-updated", loadBrand);
    return () => {
      active = false;
      window.removeEventListener("canteen-updated", loadBrand);
    };
  }, []);

  const legalButtonClass =
    "font-semibold text-slate-500 transition hover:text-[#F96D2F] cursor-pointer";

  return (
    <>
      <footer
        className={
          compact
            ? "border-t border-slate-200/80 bg-white/80 print:hidden"
            : "border-t border-slate-200 bg-white print:hidden"
        }
      >
        <div
          className={`mx-auto flex w-full max-w-7xl 2xl:max-w-[1440px] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-xs text-slate-500 ${
            compact
              ? "px-3 py-3 sm:px-5"
              : reserveHelpDeskSpace
              ? "px-3 py-3 pr-28 sm:px-5 sm:py-3 sm:pr-40 lg:pr-44"
              : "px-3 py-3 sm:px-5"
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            {showUniversityLogo && (
              <UniversityLogo variant="full" surface="light" />
            )}
            <span className="inline-flex items-center gap-1.5 font-extrabold text-[#141728]">
              <CanteenXLogo variant="emblem" surface="light" size="xs" />
              <span>{brand.platformName}</span>
            </span>
            <span className="text-slate-400">•</span>
            <span className="text-slate-500">
              &copy; {currentYear} {brand.platformName} &amp;{" "}
              {brand.universityName}. All rights reserved.
            </span>
          </div>

          <nav
            aria-label="Legal and support links"
            className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]"
          >
            <button
              type="button"
              onClick={() => setActiveDoc("terms")}
              className={legalButtonClass}
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => setActiveDoc("privacy")}
              className={legalButtonClass}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveDoc("refund")}
              className={legalButtonClass}
            >
              Refund &amp; Cancellation
            </button>
          </nav>
        </div>
      </footer>

      {activeDoc && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 p-0 sm:p-4 backdrop-blur-xs">
          <div className="relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl">
            <button
              type="button"
              onClick={() => setActiveDoc(null)}
              className="absolute top-4 right-4 rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Close legal policy"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2.5 pr-8">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF1EA] text-[#F96D2F]">
                {activeDoc === "terms" ? (
                  <FileText className="h-4.5 w-4.5" />
                ) : activeDoc === "privacy" ? (
                  <ShieldCheck className="h-4.5 w-4.5" />
                ) : (
                  <RefreshCcw className="h-4.5 w-4.5" />
                )}
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold text-[#141728]">
                  {activeDoc === "terms"
                    ? "Terms of Service"
                    : activeDoc === "privacy"
                    ? "Privacy Policy"
                    : "Refund & Cancellation Policy"}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {brand.platformName} • {brand.universityName}
                </p>
              </div>
            </div>

            {/* Policy Switcher Tabs */}
            <div className="mt-4 flex flex-wrap gap-1.5 border-b border-slate-100 pb-3">
              {(
                [
                  { id: "terms", label: "Terms" },
                  { id: "privacy", label: "Privacy" },
                  { id: "refund", label: "Refunds" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveDoc(tab.id)}
                  className={`rounded-lg px-3 py-1 text-xs font-bold transition cursor-pointer ${
                    activeDoc === tab.id
                      ? "bg-[#141728] text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600">
              {activeDoc === "terms" && (
                <>
                  <p>
                    <strong className="text-[#141728]">
                      1. Authorized Campus Access:
                    </strong>{" "}
                    {brand.platformName} is provided for authorized students,
                    faculty, department coordinators, and canteen staff of{" "}
                    {brand.universityName}.
                  </p>
                  <p>
                    <strong className="text-[#141728]">
                      2. Digital Orders &amp; QR Coupons:
                    </strong>{" "}
                    Each confirmed order issues a unique QR pickup pass valid for
                    the selected canteen branch and operating hours (IST).
                    Counter cash orders must be settled before meal collection.
                  </p>
                  <p>
                    <strong className="text-[#141728]">
                      3. Intellectual Property:
                    </strong>{" "}
                    &copy; {currentYear} {brand.platformName} &amp;{" "}
                    {brand.universityName}. All software, interface designs, and
                    brand assets are protected under applicable copyright laws.
                  </p>
                </>
              )}

              {activeDoc === "privacy" && (
                <>
                  <p>
                    <strong className="text-[#141728]">
                      1. Data Collected:
                    </strong>{" "}
                    We store your name, campus ID/roll number, department,
                    mobile number, email, order history, and UPI payment
                    reference IDs strictly to operate campus dining services.
                  </p>
                  <p>
                    <strong className="text-[#141728]">
                      2. Security &amp; Encryption:
                    </strong>{" "}
                    Passwords and OTPs are cryptographically hashed, sessions
                    use signed HTTP-only cookies, and we never store your UPI
                    PIN or bank credentials.
                  </p>
                  <p>
                    <strong className="text-[#141728]">
                      3. Canteen Isolation:
                    </strong>{" "}
                    Each canteen manager and kitchen counter only accesses
                    orders, menus, and billing records for their own assigned
                    branch.
                  </p>
                </>
              )}

              {activeDoc === "refund" && (
                <>
                  <p>
                    <strong className="text-[#141728]">
                      1. Order Cancellation:
                    </strong>{" "}
                    Once a canteen kitchen begins preparing an order, it cannot
                    be cancelled unless the item is unavailable or cancelled by
                    the canteen staff.
                  </p>
                  <p>
                    <strong className="text-[#141728]">
                      2. UPI Payment Failures &amp; Double Debits:
                    </strong>{" "}
                    If money is debited from your UPI app without an order
                    confirmation, your bank/PSP automatically reverses failed
                    UPI intents within 3–5 business days, or our Accounts team
                    reconciles it using your Gateway Ref / UTR.
                  </p>
                  <p>
                    <strong className="text-[#141728]">
                      3. Approved Refunds:
                    </strong>{" "}
                    Canteen-cancelled prepaid orders are refunded back to the
                    original UPI payment source or campus ledger after counter
                    verification.
                  </p>
                </>
              )}
            </div>

            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
              <p className="font-extrabold text-[#141728]">
                Grievance &amp; Billing Support ({brand.universityName})
              </p>
              <div className="mt-2 flex flex-wrap gap-3 text-[11px] font-semibold text-slate-600">
                <a
                  href={`mailto:${brand.helpDeskEmail.trim()}`}
                  className="inline-flex items-center gap-1.5 hover:text-[#F96D2F]"
                >
                  <Mail className="h-3.5 w-3.5 text-[#F96D2F]" />
                  <span>{brand.helpDeskEmail}</span>
                </a>
                <a
                  href={`tel:${brand.helpDeskPhone.replace(/[^\d+]/g, "")}`}
                  className="inline-flex items-center gap-1.5 hover:text-[#F96D2F]"
                >
                  <Phone className="h-3.5 w-3.5 text-[#F96D2F]" />
                  <span>{brand.helpDeskPhone}</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
