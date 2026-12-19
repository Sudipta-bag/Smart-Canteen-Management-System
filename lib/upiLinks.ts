import type { UpiAppId } from "@/components/canteenx/UpiBrandLogos";

export type DevicePlatform = "android" | "ios" | "desktop";

export function detectDevicePlatform(): DevicePlatform {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent || "";
  if (/android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  // Detect mobile browsers when "Desktop site" mode is enabled
  const maxTouch = typeof navigator.maxTouchPoints === "number" ? navigator.maxTouchPoints : 0;
  if (maxTouch > 0 && /linux|x11/i.test(ua)) return "android";
  if (maxTouch > 1 && /macintosh/i.test(ua)) return "ios";
  return "desktop";
}

const ANDROID_UPI_PACKAGES: Partial<Record<UpiAppId, string>> = {
  Navi: "com.naviapp",
  GPay: "com.google.android.apps.nbu.paisa.user",
  PhonePe: "com.phonepe.app",
  BHIM: "in.org.npci.upiapp",
  Paytm: "net.one97.paytm",
  "Amazon Pay": "in.amazon.mShop.android.shopping",
  CRED: "com.dreamplug.androidapp",
};

const IOS_UPI_SCHEMES: Partial<Record<UpiAppId, string>> = {
  Navi: "navi://upi/pay",
  GPay: "tez://upi/pay",
  PhonePe: "phonepe://pay",
  BHIM: "bhim://upi/pay",
  Paytm: "paytmmp://pay",
  "Amazon Pay": "amazonpay://upi/pay",
  CRED: "cred://upi/pay",
};

/**
 * Builds a platform-appropriate deep link for launching the selected UPI app:
 * - Android: Chrome/WebView intent:// URI targeting the exact app package with fallback to generic upi://
 * - iOS: App-specific URL scheme (tez://, phonepe://, paytmmp://, etc.)
 * - Desktop: Standard upi:// URI (used for QR rendering, not redirect)
 */
export function buildUpiAppDeepLink(
  upiUri: string,
  app: UpiAppId | string,
  platform: DevicePlatform
): string {
  const queryIndex = upiUri.indexOf("?");
  const query = queryIndex >= 0 ? upiUri.slice(queryIndex + 1) : "";

  if (platform === "android") {
    const pkg = ANDROID_UPI_PACKAGES[app as UpiAppId];
    if (pkg && query) {
      return `intent://pay?${query}#Intent;scheme=upi;package=${pkg};end`;
    }
    return upiUri;
  }

  if (platform === "ios") {
    const schemeBase = IOS_UPI_SCHEMES[app as UpiAppId];
    if (schemeBase && query) {
      return `${schemeBase}?${query}`;
    }
    return upiUri;
  }

  return upiUri;
}
