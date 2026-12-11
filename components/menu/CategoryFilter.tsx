"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface CategoryFilterProps {
  categories: string[];
  activeCategory: string;
  onSelectCategory: (category: string) => void;
}

export function CategoryFilter({
  categories,
  activeCategory,
  onSelectCategory,
}: CategoryFilterProps) {
  return (
    <div className="no-scrollbar flex items-center gap-2 overflow-x-auto py-1">
      {categories.map((category) => {
        const isActive = activeCategory === category;
        return (
          <button
            key={category}
            type="button"
            onClick={() => onSelectCategory(category)}
            className={cn(
              "shrink-0 rounded-full px-4 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer",
              isActive
                ? "bg-[#F96D2F] text-white shadow-sm shadow-[#F96D2F]/30"
                : "border border-slate-200 bg-white text-slate-600 hover:border-[#F96D2F]/40 hover:text-[#F96D2F]"
            )}
          >
            {category}
          </button>
        );
      })}
    </div>
  );
}
