"use client";

import React from "react";
import { MenuItemDTO } from "@/types/menu";
import { MenuCard } from "./MenuCard";

interface MenuGridProps {
  items: MenuItemDTO[];
  activeCategory: string;
  cartQuantities: Record<string, number>;
  onAdd: (item: MenuItemDTO) => void;
  onIncrement: (id: string) => void;
  onDecrement: (id: string) => void;
  onViewReviews?: (item: MenuItemDTO) => void;
}

export function MenuGrid({
  items,
  activeCategory,
  cartQuantities,
  onAdd,
  onIncrement,
  onDecrement,
  onViewReviews,
}: MenuGridProps) {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center">
        <p className="text-base font-bold text-slate-700">No dishes match your filter</p>
        <p className="mt-1 text-sm text-slate-500">
          Try clearing your search or switching off the Pure Veg filter.
        </p>
      </div>
    );
  }

  // When "All" is active, group dishes under category headings just like the screenshot
  if (activeCategory === "All") {
    const grouped = items.reduce<Record<string, MenuItemDTO[]>>((acc, item) => {
      if (!acc[item.category]) acc[item.category] = [];
      acc[item.category].push(item);
      return acc;
    }, {});

    const orderedCategories = ["Breakfast", "Lunch", "Beverages", "Snacks"];
    const dynamicKeys = Object.keys(grouped).sort((a, b) => {
      const ia = orderedCategories.indexOf(a);
      const ib = orderedCategories.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });

    return (
      <div className="space-y-5 sm:space-y-6">
        {dynamicKeys.map((category) => (
          <section key={category}>
            <div className="mb-2.5 sm:mb-3 flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-extrabold text-[#141728]">
                {category}
              </h2>
              <span className="text-xs font-semibold text-slate-400">
                {grouped[category].length} items
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {grouped[category].map((item) => (
                <MenuCard
                  key={item.id}
                  item={item}
                  quantity={cartQuantities[item.id] ?? 0}
                  onAdd={onAdd}
                  onIncrement={onIncrement}
                  onDecrement={onDecrement}
                  onViewReviews={onViewReviews}
                />
              ))}
            </div>
          </section>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {items.map((item) => (
        <MenuCard
          key={item.id}
          item={item}
          quantity={cartQuantities[item.id] ?? 0}
          onAdd={onAdd}
          onIncrement={onIncrement}
          onDecrement={onDecrement}
          onViewReviews={onViewReviews}
        />
      ))}
    </div>
  );
}
