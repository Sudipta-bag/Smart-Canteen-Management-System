export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export function formatCurrency(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function normalizeIdentifier(
  raw: string,
  channel: "email" | "phone"
): { valid: boolean; normalized: string; error?: string } {
  const trimmed = raw.trim();
  if (channel === "email") {
    const email = trimmed.toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return { valid: false, normalized: email, error: "Please enter a valid email address." };
    }
    return { valid: true, normalized: email };
  }

  const digits = trimmed.replace(/\D/g, "");
  // Accept 10-digit Indian phone numbers (or +91 followed by 10 digits)
  const tenDigits = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(tenDigits) && !/^\d{10}$/.test(tenDigits)) {
    return {
      valid: false,
      normalized: tenDigits,
      error: "Please enter a valid 10-digit phone number.",
    };
  }
  return { valid: true, normalized: tenDigits };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CX";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
