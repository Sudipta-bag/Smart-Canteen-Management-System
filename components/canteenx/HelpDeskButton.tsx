"use client";

import React, { useEffect, useState } from "react";
import { Headset, Mail, Phone, X } from "lucide-react";
import { useHistoryOverlay } from "@/lib/useHistoryOverlay";
import { UniversityLogo } from "./UniversityLogo";

export function HelpDeskButton() {
  const [open, setOpen] = useState(false);
  useHistoryOverlay(open, () => setOpen(false), "helpdesk");
  const [helpInfo, setHelpInfo] = useState<{
    universityName: string;
    helpDeskEmail: string;
    helpDeskPhone: string;
  }>({
    universityName: "The Neotia University",
    helpDeskEmail: "canteen.helpdesk@tnu.in",
    helpDeskPhone: "+91 33 7100 0000",
  });

  useEffect(() => {
    if (!open) return;
    fetch("/api/settings", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((settingsData) => {
        if (settingsData?.settings) {
          setHelpInfo({
            universityName:
              settingsData.settings.universityName || "The Neotia University",
            helpDeskEmail:
              settingsData.settings.helpDeskEmail || "canteen.helpdesk@tnu.in",
            helpDeskPhone:
              settingsData.settings.helpDeskPhone || "+91 33 7100 0000",
          });
        }
      })
      .catch(() => {});
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group fixed right-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] sm:right-5 sm:bottom-3.5 z-40 inline-flex items-center gap-1.5 rounded-xl sm:rounded-2xl bg-[#1F2437] px-3 py-2 sm:px-3.5 sm:py-2.5 text-xs font-extrabold text-white shadow-xl ring-1 ring-white/15 transition hover:-translate-y-0.5 hover:bg-[#F96D2F] cursor-pointer"
      >
        <Headset className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#FC8019] group-hover:text-white" />
        <span>Help Desk</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 p-0 sm:p-4 backdrop-blur-xs">
          <div className="relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute top-4 right-4 rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              aria-label="Close Help Desk"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-3 pr-8">
              <UniversityLogo variant="emblem" surface="light" className="p-1.5" />
              <div>
                <h2 className="text-lg font-extrabold text-[#141728]">
                  Campus Canteen Help Desk
                </h2>
                <p className="text-xs text-slate-500">
                  {helpInfo.universityName}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5">
              <a
                href={`tel:${helpInfo.helpDeskPhone.replace(/[^\d+]/g, "")}`}
                className="flex items-center gap-3 rounded-2xl border border-orange-200/70 bg-orange-50/70 px-4 py-3 text-sm font-bold text-[#141728] transition hover:border-[#F96D2F]/50 hover:text-[#F96D2F]"
              >
                <Phone className="h-4 w-4 shrink-0 text-[#F96D2F]" />
                <span>{helpInfo.helpDeskPhone}</span>
              </a>
              <a
                href={`mailto:${helpInfo.helpDeskEmail.trim()}`}
                className="flex items-center gap-3 rounded-2xl border border-orange-200/70 bg-orange-50/70 px-4 py-3 text-sm font-bold text-[#141728] transition hover:border-[#F96D2F]/50 hover:text-[#F96D2F]"
              >
                <Mail className="h-4 w-4 shrink-0 text-[#F96D2F]" />
                <span>{helpInfo.helpDeskEmail}</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
