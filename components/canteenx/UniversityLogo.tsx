"use client";

import React from "react";

interface UniversityLogoProps {
  variant?: "full" | "emblem";
  surface?: "light" | "dark";
  className?: string;
}

export function UniversityLogo({
  variant = "full",
  surface = "light",
  className = "",
}: UniversityLogoProps) {
  if (variant === "emblem") {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white p-1 ${
          surface === "dark"
            ? "ring-1 ring-white/20 shadow-md"
            : "border border-slate-200/90 shadow-xs"
        } ${className}`}
      >
        <img
          src="/images/brand/tnu-emblem.png"
          alt="The Neotia University"
          className="h-7 w-7 object-contain"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-white ${
        surface === "dark"
          ? "rounded-xl px-2.5 py-1.5 ring-1 ring-white/20 shadow-md"
          : "rounded-xl border border-slate-200/80 px-2 py-1 shadow-xs"
      } ${className}`}
    >
      <img
        src="/images/brand/tnu-logo.png"
        alt="AmbujaNeotia — The Neotia University"
        className="h-7 sm:h-8 w-auto object-contain"
      />
    </span>
  );
}
