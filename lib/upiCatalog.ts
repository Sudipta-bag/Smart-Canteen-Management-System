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
  defaultReliability: number;
  supportsIntent: boolean;
}

export const UPI_APPS_CATALOG: UpiAppMeta[] = [
  {
    id: "Navi",
    name: "Navi",
    tagline: "Fast 1-tap UPI & rewards",
    featured: true,
    defaultReliability: 0.96,
    supportsIntent: true,
  },
  {
    id: "GPay",
    name: "Google Pay",
    tagline: "Instant pay via GPay",
    featured: true,
    defaultReliability: 0.97,
    supportsIntent: true,
  },
  {
    id: "PhonePe",
    name: "PhonePe",
    tagline: "Pay using PhonePe UPI",
    featured: true,
    defaultReliability: 0.96,
    supportsIntent: true,
  },
  {
    id: "BHIM",
    name: "BHIM UPI",
    tagline: "Official NPCI BHIM app",
    featured: true,
    defaultReliability: 0.95,
    supportsIntent: true,
  },
  {
    id: "Paytm",
    name: "Paytm",
    tagline: "Paytm UPI & Bank",
    featured: true,
    defaultReliability: 0.95,
    supportsIntent: true,
  },
  {
    id: "Amazon Pay",
    name: "Amazon Pay",
    tagline: "Amazon Pay UPI",
    featured: false,
    defaultReliability: 0.94,
    supportsIntent: true,
  },
  {
    id: "CRED",
    name: "CRED UPI",
    tagline: "Scan & Pay via CRED",
    featured: false,
    defaultReliability: 0.94,
    supportsIntent: true,
  },
];

export const UPI_APP_IDS: UpiAppId[] = UPI_APPS_CATALOG.map((a) => a.id);

export function normalizeUpiAppId(raw?: string | null): UpiAppId | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  const match = UPI_APPS_CATALOG.find(
    (item) =>
      item.id.toLowerCase() === trimmed || item.name.toLowerCase() === trimmed
  );
  return match ? match.id : null;
}

export function getUpiAppMeta(appId: string): UpiAppMeta {
  return (
    UPI_APPS_CATALOG.find((a) => a.id === appId) ?? UPI_APPS_CATALOG[0]
  );
}
