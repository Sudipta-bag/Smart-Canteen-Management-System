"use client";

import React from "react";
import {
  BookOpen,
  Building2,
  Coffee,
  Cpu,
  Home,
  Trophy,
} from "lucide-react";
import { resolveDishImage } from "@/lib/dishPhotos";

export function getFoodImagePath(
  iconKey?: string | null,
  explicitImage?: string | null,
  dishName?: string | null
): string | null {
  return resolveDishImage(iconKey, explicitImage, dishName);
}

export function DishIllustration({ iconKey }: { iconKey?: string }) {
  const key = (iconKey || "dish").toLowerCase();

  const artworkMap: Record<string, { emoji: string; ring: string }> = {
    dosa: { emoji: "🥞", ring: "bg-amber-100/80" },
    poha: { emoji: "🍚", ring: "bg-yellow-100/80" },
    omelette: { emoji: "🍳", ring: "bg-indigo-100/80" },
    dalrice: { emoji: "🍛", ring: "bg-orange-100/80" },
    biryani: { emoji: "🍗", ring: "bg-rose-100/80" },
    paneer: { emoji: "🧀", ring: "bg-amber-100/80" },
    thali: { emoji: "🍽️", ring: "bg-orange-100/80" },
    chai: { emoji: "☕", ring: "bg-amber-100/80" },
    coffee: { emoji: "🧋", ring: "bg-stone-200/80" },
    lassi: { emoji: "🥭", ring: "bg-yellow-100/80" },
    juice: { emoji: "🍹", ring: "bg-emerald-100/80" },
    samosa: { emoji: "🥟", ring: "bg-orange-100/80" },
    sandwich: { emoji: "🥪", ring: "bg-lime-100/80" },
    noodles: { emoji: "🍜", ring: "bg-amber-100/80" },
    roll: { emoji: "🌯", ring: "bg-rose-100/80" },
    dessert: { emoji: "🍫", ring: "bg-amber-100/80" },
    dish: { emoji: "🍲", ring: "bg-orange-100/80" },
  };

  const config = artworkMap[key] ?? artworkMap.dish;

  return (
    <div
      className={`flex h-16 w-16 items-center justify-center rounded-full ${config.ring} shadow-inner transition-transform duration-200 group-hover:scale-110`}
    >
      <span className="text-3xl select-none" role="img" aria-label={key}>
        {config.emoji}
      </span>
    </div>
  );
}

export function BranchIllustration({
  iconKey,
  isOpen,
}: {
  iconKey?: string;
  isOpen: boolean;
}) {
  const key = (iconKey || "school").toLowerCase();

  if (!isOpen) {
    return (
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-500/20 text-slate-600">
        <Trophy className="h-8 w-8" />
      </div>
    );
  }

  switch (key) {
    case "school":
      return (
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/90 text-[#F96D2F] shadow-sm">
          <Building2 className="h-8 w-8" />
        </div>
      );
    case "tech":
      return (
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/90 text-indigo-500 shadow-sm">
          <Cpu className="h-8 w-8" />
        </div>
      );
    case "library":
      return (
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/90 text-emerald-600 shadow-sm">
          <BookOpen className="h-8 w-8" />
        </div>
      );
    case "hostel":
      return (
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/90 text-violet-600 shadow-sm">
          <Home className="h-8 w-8" />
        </div>
      );
    default:
      return (
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/90 text-[#F96D2F] shadow-sm">
          <Coffee className="h-8 w-8" />
        </div>
      );
  }
}

export function VegIndicator({ isVeg }: { isVeg: boolean }) {
  return (
    <span
      title={isVeg ? "Vegetarian" : "Non-Vegetarian"}
      className={`inline-flex h-4 w-4 items-center justify-center rounded-[4px] border bg-white shadow-xs ${
        isVeg ? "border-emerald-600" : "border-rose-600"
      }`}
    >
      <span
        className={`h-2 w-2 rounded-full ${
          isVeg ? "bg-emerald-600" : "bg-rose-600"
        }`}
      />
    </span>
  );
}
