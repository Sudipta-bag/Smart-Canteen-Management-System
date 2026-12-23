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

/**
 * Builds the universal NPCI UPI deep link (`upi://pay?...`) without forcing any
 * hardcoded app package or scheme.
 *
 * - Android: Triggers the native Android OS app chooser showing ONLY UPI apps
 *   actually installed on the user's device.
 * - iOS: Launches any UPI app registered to handle `upi://` on the device.
 * - Desktop: Used for QR generation so any mobile UPI app can scan and pay.
 */
export function buildUpiAppDeepLink(
  upiUri: string,
  _app?: string,
  _platform?: DevicePlatform
): string {
  return upiUri;
}

/**
 * Formats a clean human-readable UPI method label without duplicating "UPI UPI".
 */
export function formatUpiMethodLabel(
  upiApp?: string | null,
  paymentMethod?: string | null
): string {
  if (paymentMethod === "CASH") return "Cash at Counter";
  const cleaned = upiApp?.trim();
  if (cleaned) {
    if (cleaned.toUpperCase() === "UPI" || cleaned.toLowerCase() === "system upi") {
      return "UPI";
    }
    return `${cleaned} UPI`;
  }
  return paymentMethod || "UPI";
}
