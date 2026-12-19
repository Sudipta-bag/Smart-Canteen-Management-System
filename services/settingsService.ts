import { prisma } from "@/lib/db";

export interface SystemSettingsDTO {
  id: string;
  platformName: string;
  universityName: string;
  helpDeskEmail: string;
  helpDeskPhone: string;
  merchantUpiId: string;
  merchantPayeeName: string;
  defaultGstPercent: number;
  allowUpiPayment: boolean;
  allowCashPayment: boolean;
  allowSelfRegistration: boolean;
  orderingEnabled: boolean;
  maintenanceMessage: string;
  allowReviews: boolean;
  updatedAt: Date;
}

export interface UpdateSystemSettingsInput {
  platformName?: string;
  universityName?: string;
  helpDeskEmail?: string;
  helpDeskPhone?: string;
  merchantUpiId?: string;
  merchantPayeeName?: string;
  defaultGstPercent?: number;
  allowUpiPayment?: boolean;
  allowCashPayment?: boolean;
  allowSelfRegistration?: boolean;
  orderingEnabled?: boolean;
  maintenanceMessage?: string;
  allowReviews?: boolean;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UPI_REGEX = /^[\w.-]{2,}@[a-zA-Z]{2,}$/;

let cachedSettings: { data: SystemSettingsDTO; expiresAt: number } | null = null;
let inflightSettings: Promise<SystemSettingsDTO> | null = null;

export async function getSystemSettings(): Promise<SystemSettingsDTO> {
  const now = Date.now();
  if (cachedSettings && cachedSettings.expiresAt > now) {
    return cachedSettings.data;
  }
  if (inflightSettings) {
    return inflightSettings;
  }

  inflightSettings = prisma.systemSetting
    .upsert({
      where: { id: "default" },
      update: {},
      create: { id: "default" },
    })
    .then((row) => {
      cachedSettings = { data: row, expiresAt: Date.now() + 5_000 };
      return row;
    })
    .finally(() => {
      inflightSettings = null;
    });

  return inflightSettings;
}

export async function updateSystemSettings(
  input: UpdateSystemSettingsInput
): Promise<SystemSettingsDTO> {
  const current = await getSystemSettings();

  const platformName =
    input.platformName !== undefined
      ? input.platformName.trim()
      : current.platformName;
  if (!platformName || platformName.length > 60) {
    throw new Error("Platform name must be between 1 and 60 characters.");
  }

  const universityName =
    input.universityName !== undefined
      ? input.universityName.trim()
      : current.universityName;
  if (!universityName || universityName.length > 100) {
    throw new Error("University name must be between 1 and 100 characters.");
  }

  const helpDeskEmail =
    input.helpDeskEmail !== undefined
      ? input.helpDeskEmail.trim().toLowerCase()
      : current.helpDeskEmail;
  if (!EMAIL_REGEX.test(helpDeskEmail)) {
    throw new Error("Please enter a valid Help Desk support email address.");
  }

  const helpDeskPhone =
    input.helpDeskPhone !== undefined
      ? input.helpDeskPhone.trim()
      : current.helpDeskPhone;
  if (helpDeskPhone.length < 7 || helpDeskPhone.length > 24) {
    throw new Error("Please enter a valid Help Desk helpline phone number.");
  }

  const merchantUpiId =
    input.merchantUpiId !== undefined
      ? input.merchantUpiId.trim()
      : current.merchantUpiId;
  if (!UPI_REGEX.test(merchantUpiId)) {
    throw new Error(
      "Merchant UPI ID must follow the format name@bank (e.g. canteenx@okicici)."
    );
  }

  const merchantPayeeName =
    input.merchantPayeeName !== undefined
      ? input.merchantPayeeName.trim()
      : current.merchantPayeeName;
  if (!merchantPayeeName || merchantPayeeName.length > 40) {
    throw new Error("Merchant Payee Name must be 1 to 40 characters.");
  }

  let defaultGstPercent = current.defaultGstPercent;
  if (input.defaultGstPercent !== undefined) {
    const parsed = Number(input.defaultGstPercent);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 28) {
      throw new Error("Default GST (%) must be between 0 and 28.");
    }
    defaultGstPercent = Math.round(parsed * 100) / 100;
  }

  const allowUpiPayment =
    typeof input.allowUpiPayment === "boolean"
      ? input.allowUpiPayment
      : current.allowUpiPayment;
  const allowCashPayment =
    typeof input.allowCashPayment === "boolean"
      ? input.allowCashPayment
      : current.allowCashPayment;

  if (!allowUpiPayment && !allowCashPayment) {
    throw new Error(
      "At least one payment method (UPI or Cash at Counter) must remain enabled."
    );
  }

  const allowSelfRegistration =
    typeof input.allowSelfRegistration === "boolean"
      ? input.allowSelfRegistration
      : current.allowSelfRegistration;
  const orderingEnabled =
    typeof input.orderingEnabled === "boolean"
      ? input.orderingEnabled
      : current.orderingEnabled;
  const allowReviews =
    typeof input.allowReviews === "boolean"
      ? input.allowReviews
      : current.allowReviews;

  const maintenanceMessage =
    input.maintenanceMessage !== undefined
      ? input.maintenanceMessage.trim() ||
        "Campus ordering is temporarily paused by administration."
      : current.maintenanceMessage;

  const updated = await prisma.systemSetting.update({
    where: { id: "default" },
    data: {
      platformName,
      universityName,
      helpDeskEmail,
      helpDeskPhone,
      merchantUpiId,
      merchantPayeeName,
      defaultGstPercent,
      allowUpiPayment,
      allowCashPayment,
      allowSelfRegistration,
      orderingEnabled,
      maintenanceMessage,
      allowReviews,
    },
  });
  cachedSettings = { data: updated, expiresAt: Date.now() + 5_000 };
  return updated;
}
