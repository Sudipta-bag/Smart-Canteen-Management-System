"use client";

import React from "react";

export type UpiAppId =
  | "Navi"
  | "GPay"
  | "PhonePe"
  | "BHIM"
  | "Paytm"
  | "Amazon Pay"
  | "CRED";

export interface UpiAppMeta {
  id: UpiAppId;
  name: string;
  tagline: string;
  featured: boolean;
}

export const UPI_APPS_CATALOG: UpiAppMeta[] = [
  { id: "Navi", name: "Navi", tagline: "Fast 1-tap UPI & rewards", featured: true },
  { id: "GPay", name: "Google Pay", tagline: "Instant pay via GPay", featured: true },
  { id: "PhonePe", name: "PhonePe", tagline: "Pay using PhonePe UPI", featured: true },
  { id: "BHIM", name: "BHIM UPI", tagline: "Official NPCI BHIM app", featured: true },
  { id: "Paytm", name: "Paytm", tagline: "Paytm UPI & Bank", featured: true },
  { id: "Amazon Pay", name: "Amazon Pay", tagline: "Amazon Pay UPI", featured: false },
  { id: "CRED", name: "CRED UPI", tagline: "Scan & Pay via CRED", featured: false },
];

const UPI_APP_IMAGES: Record<UpiAppId, { src: string; alt: string }> = {
  Navi: { src: "/images/upi/navi.jpg", alt: "Navi UPI" },
  GPay: { src: "/images/upi/gpay.jpg", alt: "Google Pay" },
  PhonePe: { src: "/images/upi/phonepe.jpg", alt: "PhonePe" },
  BHIM: { src: "/images/upi/bhim.jpg", alt: "BHIM UPI" },
  Paytm: { src: "/images/upi/paytm.jpg", alt: "Paytm" },
  "Amazon Pay": { src: "/images/upi/amazonpay.jpg", alt: "Amazon Pay" },
  CRED: { src: "/images/upi/cred.jpg", alt: "CRED UPI" },
};

export function UpiBrandLogo({
  app,
  size = "md",
}: {
  app: UpiAppId | "OTHER";
  size?: "sm" | "md" | "lg";
}) {
  const box =
    size === "lg"
      ? "h-12 w-12 rounded-2xl"
      : size === "sm"
      ? "h-7 w-7 rounded-lg"
      : "h-9 w-9 rounded-xl";

  if (app !== "OTHER" && UPI_APP_IMAGES[app]) {
    const { src, alt } = UPI_APP_IMAGES[app];
    return (
      <span
        className={`inline-flex ${box} shrink-0 items-center justify-center overflow-hidden bg-white ring-1 ring-slate-200/90 shadow-xs`}
        aria-label={alt}
      >
        <img
          src={src}
          alt={alt}
          className="h-full w-full object-cover"
          loading="eager"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex ${box} shrink-0 items-center justify-center bg-slate-900 text-white shadow-xs`}
      aria-label="All UPI Apps"
    >
      <svg
        viewBox="0 0 24 24"
        className="h-[55%] w-[55%]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    </span>
  );
}
