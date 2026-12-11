"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Flame, Star, UtensilsCrossed } from "lucide-react";
import { BranchDTO, MenuItemDTO } from "@/types/menu";
import { SessionUser } from "@/types/user";
import { getFoodImagePath } from "@/components/menu/FoodArtwork";
import { LoginView } from "./LoginView";
import { HelpDeskButton } from "./HelpDeskButton";
import { UniversityLogo } from "./UniversityLogo";

interface LandingViewProps {
  onLoginSuccess: (user: SessionUser) => void;
}

const SWIGGY_HEADLINES = [
  "Hungry between lectures?",
  "Want hot Masala Dosa?",
  "Lunch break in 10 minutes?",
  "Late evening hostel snacks?",
];

export function LandingView({ onLoginSuccess }: LandingViewProps) {
  const [headlineIndex, setHeadlineIndex] = useState(0);
  const [liveDishes, setLiveDishes] = useState<MenuItemDTO[]>([]);
  const [liveBranches, setLiveBranches] = useState<BranchDTO[]>([]);

  useEffect(() => {
    const timer = setInterval(() => {
      setHeadlineIndex((i) => (i + 1) % SWIGGY_HEADLINES.length);
    }, 3200);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    fetch("/api/menu", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.items)) {
          setLiveDishes(data.items.slice(0, 8));
        }
        if (data && Array.isArray(data.branches)) {
          setLiveBranches(data.branches);
        }
      })
      .catch(() => {});
  }, []);

  const reviewedBranches = liveBranches.filter(
    (b) => (b._count?.reviews ?? 0) > 0 && b.rating > 0
  );
  const campusAvgRating =
    reviewedBranches.length > 0
      ? reviewedBranches.reduce((sum, b) => sum + b.rating, 0) /
        reviewedBranches.length
      : null;

  return (
    <div className="min-h-[calc(100vh-4rem)] flex flex-col justify-between bg-[#F8F9FC]">
      {/* Swiggy / Zomato Full-Viewport Split Login Experience */}
      <section className="flex-1 flex items-center">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-stretch gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:grid-cols-12 lg:gap-8">
          {/* Left Panel: Swiggy/Zomato Appetizing Food Showcase */}
          <div className="relative flex flex-col justify-between overflow-hidden rounded-3xl bg-[#141728] p-6 sm:p-8 lg:col-span-7 lg:p-10 text-white shadow-2xl min-h-[420px] lg:min-h-[560px]">
            {/* Full-bleed Background Food Photography with Rich Editorial Gradient */}
            <img
              src="/images/food/hero-feast.jpg"
              alt="Delicious Indian campus feast"
              className="absolute inset-0 h-full w-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F1221] via-[#141728]/80 to-[#141728]/55" />

            {/* Top Brand Pill */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <UniversityLogo variant="full" surface="dark" />
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/40 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-md">
                  <Flame className="h-3.5 w-3.5 text-[#FC8019]" />
                  <span>Campus Food Delivery &amp; Pre-Order</span>
                </div>
              </div>
              {campusAvgRating !== null ? (
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-600/90 px-3 py-1 text-xs font-extrabold text-white shadow-md">
                  <Star className="h-3 w-3 fill-white text-white" />
                  {campusAvgRating.toFixed(1)} Verified Rating
                </span>
              ) : (
                <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-white backdrop-blur-md">
                  {liveBranches.length || 5} Live Campus Canteens
                </span>
              )}
            </div>

            {/* Rotating Swiggy-Style Headline */}
            <div className="relative z-10 my-6 sm:my-10 space-y-3">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black leading-[1.1] tracking-tight text-white">
                {SWIGGY_HEADLINES[headlineIndex]}
              </h1>
              <p className="max-w-lg text-sm sm:text-base font-medium leading-relaxed text-slate-200/95">
                Order fresh campus food in seconds, pay easily, and pick up hot
                meals with your instant QR pass.
              </p>
            </div>

            {/* Bottom Live Campus Menu Strip */}
            <div className="relative z-10 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#FF9F68]">
                Live on Campus Menus
              </p>
              <div className="no-scrollbar flex items-center gap-3 overflow-x-auto pb-1">
                {liveDishes.map((dish) => {
                  const imgPath =
                    getFoodImagePath(dish.iconKey, dish.image, dish.name) ||
                    "/images/food/dosa.jpg";
                  const hasReviews = (dish._count?.reviews ?? 0) > 0;
                  return (
                    <div
                      key={dish.id}
                      className="flex w-40 shrink-0 items-center gap-2.5 rounded-2xl border border-white/15 bg-white/10 p-2 backdrop-blur-md"
                    >
                      <img
                        src={imgPath}
                        alt={dish.name}
                        className="h-11 w-11 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-white">
                          {dish.name}
                        </p>
                        <p className="truncate text-[11px] font-extrabold text-[#FF9F68]">
                          ₹{dish.price}
                          {hasReviews
                            ? ` • ★ ${dish.rating.toFixed(1)}`
                            : ` • ${dish.category}`}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Panel: Crisp Swiggy/Zomato Login & Sign Up Card */}
          <div
            id="landing-auth-card"
            className="flex items-center justify-center lg:col-span-5"
          >
            <LoginView variant="inline" onSuccess={onLoginSuccess} />
          </div>
        </div>
      </section>

      {/* Clean Minimal Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2.5 font-bold text-[#141728]">
            <UniversityLogo variant="full" surface="light" />
            <span className="inline-flex items-center gap-1.5">
              <UtensilsCrossed className="h-4 w-4 text-[#FC8019]" />
              <span>CanteenX</span>
            </span>
            <span className="font-normal text-slate-400">
              • The Neotia University Smart Campus Dining
            </span>
          </div>
          <div className="flex items-center gap-5 font-semibold">
            <Link href="/dashboard" className="hover:text-[#FC8019]">
              Admin Portal
            </Link>
            <Link href="/kitchen" className="hover:text-[#FC8019]">
              Kitchen Display
            </Link>
          </div>
        </div>
      </footer>

      <HelpDeskButton />
    </div>
  );
}
