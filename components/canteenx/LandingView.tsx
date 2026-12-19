"use client";

import React, { useEffect, useState } from "react";
import { Flame, Star } from "lucide-react";
import { BranchDTO, MenuItemDTO } from "@/types/menu";
import { SessionUser } from "@/types/user";
import { getFoodImagePath } from "@/components/menu/FoodArtwork";
import { fetchJsonCached } from "@/lib/clientCache";
import { AppFooter } from "@/components/layout/AppFooter";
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
    fetchJsonCached<{ items?: MenuItemDTO[]; branches?: BranchDTO[] }>(
      "/api/menu",
      10_000
    )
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
    <div className="flex min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)] flex-col justify-between bg-[#F8F9FC]">
      {/* Swiggy / Zomato Full-Viewport Split Login Experience */}
      <section className="flex flex-1 items-center">
        <div className="mx-auto grid w-full max-w-7xl 2xl:max-w-[1440px] grid-cols-1 items-stretch gap-5 px-4 py-4 sm:px-6 sm:py-6 lg:grid-cols-12 lg:gap-6 xl:gap-8 xl:py-8">
          {/* Left Panel: Swiggy/Zomato Appetizing Food Showcase */}
          <div className="relative flex min-h-[290px] sm:min-h-[380px] lg:min-h-[490px] xl:min-h-[530px] flex-col justify-between overflow-hidden rounded-2xl sm:rounded-3xl bg-[#141728] p-5 sm:p-7 xl:p-9 2xl:p-10 text-white shadow-2xl lg:col-span-7">
            {/* Full-bleed Background Food Photography with Rich Editorial Gradient */}
            <img
              src="/images/food/hero-feast.jpg"
              alt="Delicious Indian campus feast"
              className="absolute inset-0 h-full w-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0F1221] via-[#141728]/80 to-[#141728]/55" />

            {/* Top Brand Pill */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
                <UniversityLogo variant="full" surface="dark" />
                <div className="inline-flex items-center gap-1.5 sm:gap-2 rounded-full border border-white/20 bg-black/40 px-3 py-1 sm:px-3.5 sm:py-1.5 text-[11px] sm:text-xs font-bold text-white backdrop-blur-md">
                  <Flame className="h-3.5 w-3.5 text-[#FC8019] shrink-0" />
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
            <div className="relative z-10 my-5 sm:my-7 lg:my-8 space-y-2.5 sm:space-y-3">
              <h1 className="text-2xl sm:text-4xl lg:text-[2.65rem] xl:text-5xl font-black leading-[1.1] tracking-tight text-white">
                {SWIGGY_HEADLINES[headlineIndex]}
              </h1>
              <p className="max-w-lg text-xs sm:text-sm lg:text-base font-medium leading-relaxed text-slate-200/95">
                Order fresh campus food in seconds, pay easily, and pick up hot
                meals with your instant QR pass.
              </p>
              <div className="pt-1 lg:hidden">
                <button
                  type="button"
                  onClick={() =>
                    document
                      .getElementById("landing-auth-card")
                      ?.scrollIntoView({ behavior: "smooth" })
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-[#F96D2F] px-4 py-2 text-xs font-extrabold text-white shadow-lg shadow-[#F96D2F]/30 transition hover:bg-[#E45A1E] cursor-pointer"
                >
                  <span>Choose Portal &amp; Sign In</span>
                  <span aria-hidden="true">↓</span>
                </button>
              </div>
            </div>

            {/* Bottom Live Campus Menu Strip */}
            <div className="relative z-10 space-y-2">
              <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-widest text-[#FF9F68]">
                Live on Campus Menus
              </p>
              <div className="no-scrollbar flex items-center gap-2.5 sm:gap-3 overflow-x-auto pb-1">
                {liveDishes.map((dish) => {
                  const imgPath =
                    getFoodImagePath(dish.iconKey, dish.image, dish.name) ||
                    "/images/food/dosa.jpg";
                  const hasReviews = (dish._count?.reviews ?? 0) > 0;
                  return (
                    <div
                      key={dish.id}
                      className="flex w-36 sm:w-40 shrink-0 items-center gap-2 sm:gap-2.5 rounded-2xl border border-white/15 bg-white/10 p-1.5 sm:p-2 backdrop-blur-md"
                    >
                      <img
                        src={imgPath}
                        alt={dish.name}
                        className="h-10 w-10 sm:h-11 sm:w-11 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[11px] sm:text-xs font-bold text-white">
                          {dish.name}
                        </p>
                        <p className="truncate text-[10px] sm:text-[11px] font-extrabold text-[#FF9F68]">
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

      {/* Real-world Copyright & Legal Footer */}
      <AppFooter showUniversityLogo reserveHelpDeskSpace />

      <HelpDeskButton />
    </div>
  );
}
