import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "CanteenX — The Neotia University Smart Campus Dining",
  description:
    "The Neotia University multi-branch smart campus canteen ordering, OTP verification, digital QR coupons, and kitchen management.",
  icons: {
    icon: "/icon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#141728",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${plusJakarta.className} min-h-dvh overflow-x-clip bg-[#F8F9FC] text-[#141728] antialiased`}>
        {children}
      </body>
    </html>
  );
}
