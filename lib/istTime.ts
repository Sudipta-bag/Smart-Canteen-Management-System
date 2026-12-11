export interface IstBranchStatus {
  manualIsOpen: boolean;
  openTime: string;
  closeTime: string;
  openHours: string;
  isWithinSchedule: boolean;
  isOpen: boolean;
  autoClosedByTime: boolean;
  istNowHHmm: string;
  istNowFormatted: string;
}

export function isValidHHmm(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim());
}

export function hhmmToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.trim().split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function getCurrentIstInfo(now: Date = new Date()): {
  minutes: number;
  hhmm: string;
  formatted: string;
} {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const hourPart = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minutePart = parts.find((p) => p.type === "minute")?.value ?? "00";
  const hour = Number(hourPart) % 24;
  const minute = Number(minutePart);
  const hhmm = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

  return {
    minutes: hour * 60 + minute,
    hhmm,
    formatted: `${formatTime12h(hhmm)} IST`,
  };
}

export function formatTime12h(hhmm: string): string {
  if (!isValidHHmm(hhmm)) return hhmm;
  const [hStr, mStr] = hhmm.trim().split(":");
  const h24 = Number(hStr);
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mStr} ${suffix}`;
}

export function formatOpenHoursRange(openTime: string, closeTime: string): string {
  return `${formatTime12h(openTime)} - ${formatTime12h(closeTime)}`;
}

export function isWithinIstSchedule(
  openTime: string,
  closeTime: string,
  nowMinutes: number = getCurrentIstInfo().minutes
): boolean {
  if (!isValidHHmm(openTime) || !isValidHHmm(closeTime)) {
    return true;
  }
  const openMin = hhmmToMinutes(openTime);
  const closeMin = hhmmToMinutes(closeTime);

  if (openMin === closeMin) {
    return false;
  }
  if (openMin < closeMin) {
    return nowMinutes >= openMin && nowMinutes < closeMin;
  }
  // Overnight window (e.g., 18:00 to 02:00)
  return nowMinutes >= openMin || nowMinutes < closeMin;
}

export function computeBranchStatus(
  branch: {
    isOpen: boolean;
    openTime?: string | null;
    closeTime?: string | null;
    openHours?: string | null;
  },
  now: Date = new Date()
): IstBranchStatus {
  const openTime = branch.openTime && isValidHHmm(branch.openTime) ? branch.openTime : "08:00";
  const closeTime = branch.closeTime && isValidHHmm(branch.closeTime) ? branch.closeTime : "21:00";
  const ist = getCurrentIstInfo(now);
  const isWithinSchedule = isWithinIstSchedule(openTime, closeTime, ist.minutes);
  const manualIsOpen = Boolean(branch.isOpen);
  const effectiveIsOpen = manualIsOpen && isWithinSchedule;

  return {
    manualIsOpen,
    openTime,
    closeTime,
    openHours: formatOpenHoursRange(openTime, closeTime),
    isWithinSchedule,
    isOpen: effectiveIsOpen,
    autoClosedByTime: manualIsOpen && !isWithinSchedule,
    istNowHHmm: ist.hhmm,
    istNowFormatted: ist.formatted,
  };
}
