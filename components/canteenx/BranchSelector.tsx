"use client";

import React, { useMemo, useState } from "react";
import { ArrowRight, Clock, MapPin, Search, Star, UtensilsCrossed } from "lucide-react";
import { BranchDTO } from "@/types/menu";
import { BranchIllustration } from "@/components/menu/FoodArtwork";
import { formatTime12h } from "@/lib/istTime";

interface BranchSelectorProps {
  branches: BranchDTO[];
  selectedBranchId?: string | null;
  onSelectBranch: (branch: BranchDTO) => void;
  onViewReviews?: (branch: BranchDTO) => void;
  compactHeader?: boolean;
}

export function BranchSelector({
  branches,
  selectedBranchId,
  onSelectBranch,
  onViewReviews,
  compactHeader = false,
}: BranchSelectorProps) {
  const [search, setSearch] = useState("");
  const [openOnly, setOpenOnly] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter((b) => {
      if (openOnly && !b.isOpen) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.location.toLowerCase().includes(q)
      );
    });
  }, [branches, search, openOnly]);

  const themeBg: Record<string, string> = {
    peach: "from-[#FFF1E8] via-[#FFE7D8] to-[#FFDCC7]",
    sky: "from-[#EEF4FF] via-[#E3EDFF] to-[#D6E4FF]",
    mint: "from-[#ECFBF2] via-[#DCF6E7] to-[#CCF0DC]",
    slate: "from-slate-400 to-slate-500",
    lavender: "from-[#F4EEFF] via-[#EAE0FF] to-[#DFD0FF]",
  };

  return (
    <div className={compactHeader ? "" : "mx-auto max-w-7xl 2xl:max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8"}>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl sm:text-2xl font-extrabold tracking-tight text-[#141728]">
            <span>Top Campus Canteens</span>
            <UtensilsCrossed className="h-5 w-5 text-[#F96D2F]" />
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Pick an outlet to browse live menus and skip the counter queue
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 sm:w-60">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter canteens..."
              className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-sm text-[#141728] placeholder:text-slate-400 outline-none transition focus:border-[#F96D2F] focus:ring-3 focus:ring-[#F96D2F]/15"
            />
          </div>
          <button
            type="button"
            onClick={() => setOpenOnly((v) => !v)}
            className={`h-10 rounded-xl px-3.5 text-xs font-bold transition cursor-pointer ${
              openOnly
                ? "bg-[#F96D2F] text-white shadow-xs"
                : "border border-slate-200 bg-white text-slate-600 hover:border-[#F96D2F]/40"
            }`}
          >
            Open Now Only
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {filtered.map((branch) => {
          const isSelected = selectedBranchId === branch.id;
          const bgClass = branch.isOpen
            ? themeBg[branch.themeColor] || themeBg.peach
            : "from-slate-500 to-slate-600";

          const reviewCount = branch._count?.reviews ?? 0;

          return (
            <div
              key={branch.id}
              role={branch.isOpen ? "button" : undefined}
              tabIndex={branch.isOpen ? 0 : undefined}
              onClick={() => {
                if (branch.isOpen) onSelectBranch(branch);
              }}
              onKeyDown={(e) => {
                if (branch.isOpen && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  onSelectBranch(branch);
                }
              }}
              className={`group flex flex-col overflow-hidden rounded-2xl border text-left transition-all duration-200 ${
                branch.isOpen
                  ? `cursor-pointer bg-white hover:-translate-y-1 hover:shadow-xl ${
                      isSelected
                        ? "border-[#F96D2F] ring-2 ring-[#F96D2F]/25 shadow-md"
                        : "border-slate-200/80 shadow-xs"
                    }`
                  : "cursor-not-allowed border-slate-200 bg-slate-50 opacity-85"
              }`}
            >
              {/* Swiggy/Zomato Style Restaurant Header Banner */}
              <div
                className={`relative flex h-40 sm:h-44 w-full items-center justify-center overflow-hidden bg-gradient-to-br ${bgClass}`}
              >
                {branch.image ? (
                  <>
                    <img
                      src={branch.image}
                      alt={branch.name}
                      decoding="async"
                      className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                        !branch.isOpen ? "grayscale opacity-60" : ""
                      }`}
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />
                  </>
                ) : (
                  <BranchIllustration
                    iconKey={branch.iconKey}
                    isOpen={branch.isOpen}
                  />
                )}

                {!branch.isOpen && (
                  <span className="absolute z-10 rounded-full bg-white px-4 py-1 text-xs font-extrabold tracking-wider text-rose-600 shadow-md">
                    CLOSED
                  </span>
                )}

                {branch.isOpen && typeof branch._count?.menuItems === "number" && (
                  <span className="absolute top-3 right-3 z-10 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#141728] ring-1 ring-black/5 shadow-sm backdrop-blur-xs">
                    <UtensilsCrossed className="h-3 w-3 text-[#F96D2F]" />
                    <span>
                      {branch._count.menuItems}{" "}
                      {branch._count.menuItems === 1 ? "dish" : "dishes"}
                    </span>
                  </span>
                )}

                {/* Swiggy-style bottom pickup time & rating bar */}
                <div className="absolute bottom-2.5 left-3 right-3 z-10 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onViewReviews?.(branch);
                    }}
                    title="View canteen ratings & reviews"
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-extrabold text-white shadow-xs transition cursor-pointer ${
                      reviewCount > 0
                        ? "bg-emerald-600 hover:bg-emerald-700"
                        : "bg-slate-800/85 hover:bg-slate-900"
                    }`}
                  >
                    <Star
                      className={`h-3 w-3 ${
                        reviewCount > 0
                          ? "fill-white text-white"
                          : "fill-amber-400 text-amber-400"
                      }`}
                    />
                    {reviewCount > 0 ? (
                      <>
                        <span>{branch.rating.toFixed(1)}</span>
                        <span className="font-semibold text-emerald-100">
                          ({reviewCount})
                        </span>
                      </>
                    ) : (
                      <span>No ratings yet</span>
                    )}
                  </button>
                  <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-[#141728] shadow-xs">
                    {branch.isOpen
                      ? branch.prepTimeLabel || "10-15 mins"
                      : branch.openTime
                      ? `Opens ${formatTime12h(branch.openTime)} IST`
                      : "Closed"}
                  </span>
                </div>
              </div>

              {/* Card Details */}
              <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base sm:text-lg font-extrabold text-[#141728] group-hover:text-[#F96D2F] transition-colors">
                      {branch.name}
                    </h3>
                  </div>
                  {branch.description && (
                    <p className="mt-1 text-xs text-slate-600 line-clamp-1">
                      {branch.description}
                    </p>
                  )}
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#F96D2F]" />
                    <span>{branch.location}</span>
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Clock className="h-3 w-3 shrink-0" />
                    <span>{branch.openHours} (IST)</span>
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                      branch.isOpen ? "text-emerald-600" : "text-rose-500"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        branch.isOpen ? "bg-emerald-500 animate-pulse" : "bg-rose-500"
                      }`}
                    />
                    {branch.isOpen ? "Open Now" : "Closed"}
                  </span>

                  {branch.isOpen && (
                    <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#F96D2F] transition-transform group-hover:translate-x-0.5">
                      View Menu
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
