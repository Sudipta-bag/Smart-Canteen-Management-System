"use client";

import React, { useEffect, useState } from "react";
import { Clock, Minus, Plus, Star } from "lucide-react";
import { MenuItemDTO } from "@/types/menu";
import { DishIllustration, getFoodImagePath, VegIndicator } from "./FoodArtwork";

interface MenuCardProps {
  item: MenuItemDTO;
  quantity: number;
  onAdd: (item: MenuItemDTO) => void;
  onIncrement: (id: string) => void;
  onDecrement: (id: string) => void;
  onViewReviews?: (item: MenuItemDTO) => void;
}

export const MenuCard = React.memo(function MenuCard({
  item,
  quantity,
  onAdd,
  onIncrement,
  onDecrement,
  onViewReviews,
}: MenuCardProps) {
  const [imgError, setImgError] = useState(false);
  const imageSrc = getFoodImagePath(item.iconKey, item.image, item.name);

  useEffect(() => {
    setImgError(false);
  }, [imageSrc]);

  return (
    <div className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg">
      {/* Real Swiggy/Zomato Style Food Image Header with graceful fallback */}
      <div className="relative flex h-32 sm:h-36 w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#FFF1E8] via-[#FFF6F0] to-[#FFE8DA]">
        {imageSrc && !imgError ? (
          <img
            src={imageSrc}
            alt={item.name}
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <DishIllustration iconKey={item.iconKey} />
        )}

        {/* Subtle bottom gradient for crisp badge legibility */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />

        {/* Veg / Non-Veg Marker */}
        <div className="absolute top-3 right-3">
          <VegIndicator isVeg={item.isVeg} />
        </div>

        {/* Category Badge */}
        <div className="absolute top-3 left-3">
          <span className="rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#141728] shadow-xs">
            {item.category}
          </span>
        </div>

        {/* Rating & Prep Time (Swiggy/Zomato green rating pill) */}
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between">
          {(item._count?.reviews ?? 0) > 0 ? (
            <button
              type="button"
              onClick={() => onViewReviews?.(item)}
              title="View dish ratings & reviews"
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-0.5 text-[11px] font-extrabold text-white shadow-xs transition hover:bg-emerald-700 cursor-pointer"
            >
              <Star className="h-3 w-3 fill-white text-white" />
              <span>{item.rating.toFixed(1)}</span>
              <span className="font-semibold text-emerald-100">
                ({item._count?.reviews})
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onViewReviews?.(item)}
              title="View dish ratings & reviews"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800/85 px-2 py-0.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-slate-900 cursor-pointer"
            >
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              <span>New</span>
            </button>
          )}
          <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-bold text-slate-700 shadow-xs">
            <Clock className="h-3 w-3 text-[#F96D2F]" />
            {item.prepTimeMins} mins
          </span>
        </div>
      </div>

      {/* Dish Content */}
      <div className="flex flex-1 flex-col justify-between p-3 sm:p-3.5">
        <div>
          <h3 className="text-sm sm:text-base font-extrabold text-[#141728] line-clamp-1">
            {item.name}
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 line-clamp-2 min-h-[2rem]">
            {item.description || "Freshly prepared campus canteen special."}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
          <div>
            <span className="text-base sm:text-lg font-extrabold text-[#141728]">
              ₹{item.price}
            </span>
          </div>

          {!item.isAvailable ? (
            <span className="rounded-xl bg-slate-100 px-3.5 py-1.5 text-xs font-bold text-slate-400">
              Unavailable
            </span>
          ) : quantity === 0 ? (
            <button
              type="button"
              onClick={() => onAdd(item)}
              className="inline-flex items-center gap-1 rounded-xl border border-[#F96D2F]/30 bg-white px-4 py-1.5 text-xs font-extrabold uppercase tracking-wide text-[#F96D2F] shadow-xs transition hover:bg-[#F96D2F] hover:text-white active:scale-95 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.75]" />
              Add
            </button>
          ) : (
            <div className="inline-flex items-center overflow-hidden rounded-xl border border-[#F96D2F] bg-[#FFF5EF] shadow-xs">
              <button
                type="button"
                onClick={() => onDecrement(item.id)}
                className="flex h-8 w-8 items-center justify-center text-[#F96D2F] transition hover:bg-[#FFE4D4] cursor-pointer"
                aria-label={`Decrease quantity of ${item.name}`}
              >
                <Minus className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
              <span className="min-w-[1.75rem] text-center text-xs font-extrabold text-[#141728]">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => onIncrement(item.id)}
                className="flex h-8 w-8 items-center justify-center bg-[#F96D2F] text-white transition hover:bg-[#E45A1E] cursor-pointer"
                aria-label={`Increase quantity of ${item.name}`}
              >
                <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
