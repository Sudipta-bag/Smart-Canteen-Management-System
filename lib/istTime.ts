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

export function getIstDateKey(dateInput: Date | string = new Date()): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  return year && month && day ? `${year}-${month}-${day}` : "";
}

export function formatOrderDate(dateInput: Date | string): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatOrderTime(dateInput: Date | string): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatOrderDateTime(dateInput: Date | string): string {
  const dateStr = formatOrderDate(dateInput);
  const timeStr = formatOrderTime(dateInput);
  if (!dateStr && !timeStr) return "";
  return `${dateStr}, ${timeStr}`;
}

export function formatRelativeOrderDateTime(dateInput: Date | string): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const orderKey = getIstDateKey(d);
  const todayKey = getIstDateKey(now);
  const yesterdayKey = getIstDateKey(new Date(now.getTime() - 86_400_000));
  const datePart = formatOrderDate(d);
  const timePart = formatOrderTime(d);

  if (orderKey === todayKey) {
    return `Today, ${datePart} • ${timePart}`;
  }
  if (orderKey === yesterdayKey) {
    return `Yesterday, ${datePart} • ${timePart}`;
  }
  return `${datePart} • ${timePart}`;
}
