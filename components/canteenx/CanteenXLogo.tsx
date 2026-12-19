"use client";

import React, { useEffect, useId, useState } from "react";
import { fetchJsonCached } from "@/lib/clientCache";

interface CanteenXLogoProps {
  variant?: "full" | "emblem";
  surface?: "dark" | "light";
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  showWordmark?: boolean;
}

const SIZE_CLASSES: Record<
  NonNullable<CanteenXLogoProps["size"]>,
  { box: string; text: string }
> = {
  xs: { box: "h-5 w-5 rounded-md", text: "text-xs" },
  sm: { box: "h-7 w-7 rounded-lg", text: "text-sm" },
  md: { box: "h-9 w-9 rounded-xl", text: "text-lg" },
  lg: { box: "h-10 w-10 rounded-xl", text: "text-xl" },
};

export function CanteenXLogo({
  variant = "full",
  surface = "dark",
  size = "md",
  className = "",
  showWordmark,
}: CanteenXLogoProps) {
  const [platformName, setPlatformName] = useState("CanteenX");
  const shouldShowWordmark = showWordmark ?? variant === "full";
  const gradId = useId();

  useEffect(() => {
    if (!shouldShowWordmark) return;
    let active = true;
    const syncBrand = () => {
      fetchJsonCached<{ settings?: { platformName?: string } }>(
        "/api/settings",
        30_000
      )
        .then((data) => {
          if (active && data?.settings?.platformName?.trim()) {
            setPlatformName(data.settings.platformName.trim());
          }
        })
        .catch(() => {});
    };

    syncBrand();
    window.addEventListener("canteen-updated", syncBrand);
    return () => {
      active = false;
      window.removeEventListener("canteen-updated", syncBrand);
    };
  }, [shouldShowWordmark]);

  const dims = SIZE_CLASSES[size];
  const isDefaultName = platformName.toLowerCase() === "canteenx";

  const emblem = (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-[#FF512F] via-[#F96D2F] to-[#FF914D] shadow-md ${
        surface === "dark"
          ? "shadow-[#F96D2F]/25 ring-1 ring-white/15"
          : "shadow-[#F96D2F]/20 ring-1 ring-[#F96D2F]/25"
      } ${dims.box}`}
    >
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="h-full w-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient
            id={gradId}
            x1="4"
            y1="2"
            x2="36"
            y2="38"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#FF512F" />
            <stop offset="55%" stopColor="#F96D2F" />
            <stop offset="100%" stopColor="#FF914D" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="40" height="40" rx="11" fill={`url(#${gradId})`} />
        <path
          d="M16.5 10.5c0-1.3 1-1.8 1-3"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeOpacity="0.9"
        />
        <path
          d="M23.5 10.5c0-1.3 1-1.8 1-3"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeOpacity="0.9"
        />
        <circle cx="20" cy="12.5" r="2" fill="#FFFFFF" />
        <path
          d="M9.5 25.5c0-5.8 4.7-10.5 10.5-10.5s10.5 4.7 10.5 10.5H9.5Z"
          fill="#FFFFFF"
        />
        <path
          d="M13.5 22c1-2.6 3.3-4.2 6-4.5"
          stroke="#F96D2F"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeOpacity="0.38"
        />
        <rect x="7.5" y="27.5" width="25" height="3" rx="1.5" fill="#FFFFFF" />
      </svg>
    </span>
  );

  if (!shouldShowWordmark) {
    return (
      <span className={`inline-flex shrink-0 items-center ${className}`}>
        {emblem}
      </span>
    );
  }

  return (
    <span className={`inline-flex min-w-0 items-center gap-2.5 ${className}`}>
      {emblem}
      <span
        className={`truncate font-extrabold tracking-tight ${dims.text} ${
          surface === "dark" ? "text-white" : "text-[#141728]"
        }`}
      >
        {isDefaultName ? (
          <>
            <span className="text-[#F96D2F]">Canteen</span>
            <span>X</span>
          </>
        ) : (
          platformName
        )}
      </span>
    </span>
  );
}
