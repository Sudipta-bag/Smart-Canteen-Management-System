import crypto from "crypto";
import { prisma } from "@/lib/db";
import {
  generateSixDigitOtp,
  getOtpExpiryDate,
  hashOtp,
  hashPassword,
  MAX_OTP_ATTEMPTS,
  signSessionToken,
  verifyOtpHash,
  verifyPassword,
} from "@/lib/auth";
import { normalizeIdentifier } from "@/lib/utils";
import { AccountType, SessionRole } from "@/types/user";
import { notifyRoles } from "@/services/notificationService";
import { getSystemSettings } from "@/services/settingsService";

export function mapAccountTypeToSessionRole(accountType: AccountType): SessionRole {
  switch (accountType) {
    case "ADMIN":
      return "ADMIN";
    case "CANTEEN_MANAGER":
      return "CANTEEN_MANAGER";
    case "CAFETERIA_STAFF":
      return "CAFETERIA_STAFF";
    case "UNIVERSITY":
      return "UNIVERSITY";
    case "DEPARTMENT":
      return "DEPARTMENT";
    case "ACCOUNTS":
      return "ACCOUNTS";
    default:
      return "CUSTOMER";
  }
}

export interface OtpRequestResult {
  ok: boolean;
  error?: string;
  identifier?: string;
  maskedIdentifier?: string;
  channel?: "email" | "phone";
  expiresInSeconds?: number;
  /** Delivered in local/dev environments when no SMS/SMTP gateway is configured */
  deliveredOtp?: string;
  deliveryChannelLabel?: string;
}

export interface RegisterAccountInput {
  accountType: AccountType;
  name: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
  rollNumber?: string;
  department?: string;
  semester?: string;
  studentOrStaffId?: string;
}

export interface RegisterAccountResult {
  ok: boolean;
  error?: string;
  phone?: string;
  email?: string;
}

export interface SignupProfileInput {
  name?: string;
  accountType?: AccountType;
  studentOrStaffId?: string;
  rollNumber?: string;
  department?: string;
  semester?: string;
}

export interface OtpVerifyResult {
  ok: boolean;
  error?: string;
  token?: string;
  customer?: {
    id: string;
    name: string;
    accountType: AccountType;
    email: string | null;
    phone: string | null;
    studentOrStaffId: string | null;
    rollNumber: string | null;
    department: string | null;
    semester: string | null;
    branchId: string | null;
    branchName: string | null;
    walletBalance: number;
    loyaltyPoints: number;
  };
}

function maskIdentifier(identifier: string, channel: "email" | "phone"): string {
  if (channel === "phone") {
    return `+91 ••••••${identifier.slice(-4)}`;
  }
  const [local, domain] = identifier.split("@");
  const visible = local.slice(0, 2);
  return `${visible}${"•".repeat(Math.max(2, local.length - 2))}@${domain}`;
}

export async function registerAccount(
  input: RegisterAccountInput
): Promise<RegisterAccountResult> {
  if (input.accountType === "CANTEEN_MANAGER") {
    return {
      ok: false,
      error:
        "Canteen Management accounts are created by Admin when adding or configuring a canteen.",
    };
  }
  if (input.accountType === "CAFETERIA_STAFF") {
    return {
      ok: false,
      error:
        "Cafeteria Management accounts are created by your Canteen Manager inside Canteen Settings.",
    };
  }

  const sysSettings = await getSystemSettings();
  if (!sysSettings.allowSelfRegistration && input.accountType !== "ADMIN") {
    return {
      ok: false,
      error:
        "New student & faculty self-registrations are temporarily paused by campus administration.",
    };
  }

  const phoneCheck = normalizeIdentifier(input.phone, "phone");
  if (!phoneCheck.valid) {
    return { ok: false, error: phoneCheck.error };
  }

  const emailCheck = normalizeIdentifier(input.email, "email");
  if (!emailCheck.valid) {
    return { ok: false, error: emailCheck.error };
  }

  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: "Please enter your full name." };
  }

  if (input.accountType === "STUDENT") {
    if (!input.rollNumber?.trim()) {
      return { ok: false, error: "Please enter Student Roll No." };
    }
    if (!input.department?.trim()) {
      return { ok: false, error: "Please select your Department." };
    }
    if (!input.semester?.trim()) {
      return { ok: false, error: "Please select your Semester." };
    }
  }

  if (
    (input.accountType === "FACULTY" || input.accountType === "DEPARTMENT") &&
    !input.department?.trim()
  ) {
    return { ok: false, error: "Please select your Department." };
  }

  if (!input.password || input.password.length < 6) {
    return {
      ok: false,
      error: "Password must be at least 6 characters long.",
    };
  }

  if (input.password !== input.confirmPassword) {
    return {
      ok: false,
      error: "Password and Confirm Password do not match.",
    };
  }

  const normalizedPhone = phoneCheck.normalized;
  const normalizedEmail = emailCheck.normalized;

  const existing = await prisma.customer.findFirst({
    where: {
      OR: [{ phone: normalizedPhone }, { email: normalizedEmail }],
    },
  });

  if (existing && existing.passwordHash) {
    return {
      ok: false,
      error:
        "An account already exists with this mobile number or Gmail/email. Please login instead.",
    };
  }

  const allowedSignupTypes: AccountType[] = ["STUDENT", "FACULTY"];
  if (input.accountType === "ADMIN") {
    const existingAdminCount = await prisma.customer.count({
      where: { accountType: "ADMIN" },
    });
    if (existingAdminCount > 0) {
      return {
        ok: false,
        error:
          "An Admin account already exists. Additional Admin or portal accounts must be created by an existing Admin.",
      };
    }
    allowedSignupTypes.push("ADMIN");
  } else if (!allowedSignupTypes.includes(input.accountType)) {
    return {
      ok: false,
      error:
        "Self-registration is only open for Student and Faculty accounts. Portal accounts are provisioned by Admin.",
    };
  }

  const normalizedType: AccountType = allowedSignupTypes.includes(input.accountType)
    ? input.accountType
    : "STUDENT";

  const userCode =
    input.studentOrStaffId?.trim() ||
    (normalizedType === "STUDENT" && input.rollNumber?.trim()
      ? input.rollNumber.trim().toUpperCase()
      : `USR${crypto.randomInt(100000, 999999)}`);

  // Ensure studentOrStaffId isn't already claimed by a different account
  const idOwner = await prisma.customer.findUnique({
    where: { studentOrStaffId: userCode },
  });
  if (idOwner && idOwner.id !== existing?.id) {
    return {
      ok: false,
      error: `ID "${userCode}" is already registered to another account.`,
    };
  }

  const passwordHash = hashPassword(input.password);

  if (existing) {
    if (existing.accountType !== "STUDENT" && existing.accountType !== "FACULTY") {
      return {
        ok: false,
        error:
          "This phone number or email is linked to a staff/admin record. Contact Admin to activate.",
      };
    }
    await prisma.customer.update({
      where: { id: existing.id },
      data: {
        name,
        accountType: normalizedType,
        phone: normalizedPhone,
        email: normalizedEmail,
        passwordHash,
        studentOrStaffId: existing.studentOrStaffId || userCode,
        rollNumber: input.rollNumber?.trim() || null,
        department: input.department?.trim() || null,
        semester: input.semester?.trim() || null,
      },
    });
  } else {
    const created = await prisma.customer.create({
      data: {
        name,
        accountType: normalizedType,
        email: normalizedEmail,
        phone: normalizedPhone,
        passwordHash,
        studentOrStaffId: userCode,
        rollNumber: input.rollNumber?.trim() || null,
        department: input.department?.trim() || null,
        semester: input.semester?.trim() || null,
        walletBalance: 500,
        loyaltyPoints: 25,
      },
    });

    if (
      (normalizedType === "STUDENT" || normalizedType === "FACULTY") &&
      created.department
    ) {
      await notifyRoles({
        accountTypes: ["DEPARTMENT"],
        department: created.department,
        excludeRecipientId: created.id,
        title: `New ${normalizedType === "FACULTY" ? "Faculty" : "Student"} Joined`,
        message: `${created.name} registered under ${created.department}.`,
        category: "GENERAL",
        link: "/department-portal",
      });
    } else if (
      normalizedType === "UNIVERSITY" ||
      normalizedType === "ACCOUNTS" ||
      normalizedType === "DEPARTMENT"
    ) {
      await notifyRoles({
        accountTypes: ["ADMIN"],
        excludeRecipientId: created.id,
        title: `New Portal Officer Registered`,
        message: `${created.name} signed up under ${normalizedType.replace("_", " ")} portal.`,
        category: "ADMIN",
        link: "/customers",
      });
    }
  }

  return {
    ok: true,
    phone: normalizedPhone,
    email: normalizedEmail,
  };
}

export async function requestLoginOtp(
  rawIdentifier: string,
  channel: "email" | "phone"
): Promise<OtpRequestResult> {
  const check = normalizeIdentifier(rawIdentifier, channel);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const identifier = check.normalized;
  const otp = generateSixDigitOtp();
  const otpHash = hashOtp(identifier, otp);
  const expiresAt = getOtpExpiryDate();

  await prisma.$transaction([
    prisma.otpVerification.updateMany({
      where: { identifier, consumed: false },
      data: { consumed: true },
    }),
    prisma.otpVerification.create({
      data: {
        identifier,
        channel,
        otpHash,
        expiresAt,
      },
    }),
  ]);

  const hasExternalGateway = Boolean(
    process.env.SMTP_HOST || process.env.TWILIO_ACCOUNT_SID
  );

  console.info(
    `[CanteenX Auth] Generated 6-digit OTP for ${channel} (${identifier}): ${otp} (expires ${expiresAt.toISOString()})`
  );

  return {
    ok: true,
    identifier,
    maskedIdentifier: maskIdentifier(identifier, channel),
    channel,
    expiresInSeconds: 300,
    deliveryChannelLabel:
      channel === "phone" ? "SMS Gateway" : "Email Verification",
    deliveredOtp: hasExternalGateway ? undefined : otp,
  };
}

export async function verifyPasswordAndRequestOtp(
  rawIdentifier: string,
  channel: "email" | "phone",
  password: string,
  expectedAccountType?: AccountType
): Promise<OtpRequestResult> {
  const check = normalizeIdentifier(rawIdentifier, channel);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  if (!password) {
    return { ok: false, error: "Please enter your password." };
  }

  const identifier = check.normalized;
  const customer = await prisma.customer.findFirst({
    where: channel === "email" ? { email: identifier } : { phone: identifier },
  });

  if (!customer) {
    return {
      ok: false,
      error: `No account found for this ${
        channel === "email" ? "email" : "mobile number"
      }. Please create an account first.`,
    };
  }

  if (!customer.passwordHash) {
    return {
      ok: false,
      error: "Please create an account with a password first.",
    };
  }

  if (expectedAccountType && customer.accountType !== expectedAccountType) {
    const labelMap: Record<string, string> = {
      STUDENT: "Student Portal",
      FACULTY: "Faculty / Staff Portal",
      ADMIN: "Admin Portal",
      CANTEEN_MANAGER: "Canteen Management",
      CAFETERIA_STAFF: "Cafeteria Management",
      UNIVERSITY: "University Login",
      DEPARTMENT: "Departmental Login",
      ACCOUNTS: "Accounts Portal",
    };
    const actualLabel = labelMap[customer.accountType] || customer.accountType;
    return {
      ok: false,
      error: `This account is registered under ${actualLabel}. Please select ${actualLabel} to login.`,
    };
  }

  const isPasswordValid = verifyPassword(password, customer.passwordHash);
  if (!isPasswordValid) {
    return {
      ok: false,
      error: "Incorrect password. Please check your password and try again.",
    };
  }

  if (
    customer.accountType === "CANTEEN_MANAGER" ||
    customer.accountType === "CAFETERIA_STAFF"
  ) {
    const branch = await resolveManagerBranch(customer.id, customer.branchId, customer.department);
    if (!branch) {
      return {
        ok: false,
        error:
          customer.accountType === "CANTEEN_MANAGER"
            ? "This Canteen Management account is not assigned to any canteen. Ask Admin to set credentials on a canteen branch."
            : "This Cafeteria Management account is not assigned to any canteen. Ask your Canteen Manager to configure it in Canteen Settings.",
      };
    }
  }

  // Password matched -> generate fresh dynamic 6-digit OTP
  return requestLoginOtp(identifier, channel);
}

async function resolveManagerBranch(
  customerId: string,
  branchId: string | null,
  department: string | null
): Promise<{ id: string; name: string } | null> {
  if (branchId) {
    const branch = await prisma.branch.findUnique({
      where: { id: branchId },
      select: { id: true, name: true },
    });
    if (branch) return branch;
  }

  if (department) {
    const branch = await prisma.branch.findFirst({
      where: { name: department },
      select: { id: true, name: true },
    });
    if (branch) {
      await prisma.customer.update({
        where: { id: customerId },
        data: { branchId: branch.id },
      });
      return branch;
    }
  }

  return null;
}

export async function verifyLoginOtp(
  rawIdentifier: string,
  channel: "email" | "phone",
  rawOtp: string,
  _profile?: SignupProfileInput
): Promise<OtpVerifyResult> {
  const check = normalizeIdentifier(rawIdentifier, channel);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const identifier = check.normalized;
  const otp = rawOtp.replace(/\D/g, "");
  if (otp.length !== 6) {
    return { ok: false, error: "Please enter the complete 6-digit OTP." };
  }

  const record = await prisma.otpVerification.findFirst({
    where: { identifier, consumed: false },
    orderBy: { createdAt: "desc" },
  });

  if (!record) {
    return {
      ok: false,
      error: "No active OTP found. Please request a new 6-digit OTP.",
    };
  }

  if (record.expiresAt.getTime() < Date.now()) {
    await prisma.otpVerification.update({
      where: { id: record.id },
      data: { consumed: true },
    });
    return {
      ok: false,
      error: "This OTP has expired. Please request a fresh OTP.",
    };
  }

  if (record.attempts >= MAX_OTP_ATTEMPTS) {
    await prisma.otpVerification.update({
      where: { id: record.id },
      data: { consumed: true },
    });
    return {
      ok: false,
      error: "Too many incorrect attempts. Please request a new OTP.",
    };
  }

  const isMatch = verifyOtpHash(identifier, otp, record.otpHash);
  if (!isMatch) {
    const nextAttempts = record.attempts + 1;
    await prisma.otpVerification.update({
      where: { id: record.id },
      data: {
        attempts: nextAttempts,
        consumed: nextAttempts >= MAX_OTP_ATTEMPTS,
      },
    });
    const remaining = MAX_OTP_ATTEMPTS - nextAttempts;
    return {
      ok: false,
      error:
        remaining > 0
          ? `Invalid 6-digit OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} left.`
          : "Too many incorrect attempts. Please request a new OTP.",
    };
  }

  await prisma.otpVerification.update({
    where: { id: record.id },
    data: { consumed: true },
  });

  const customer = await prisma.customer.findFirst({
    where: channel === "email" ? { email: identifier } : { phone: identifier },
    include: {
      branch: { select: { id: true, name: true } },
    },
  });

  if (!customer) {
    return {
      ok: false,
      error: "Account not found. Please create an account first.",
    };
  }

  const normalizedType: AccountType =
    (customer.accountType as AccountType) || "STUDENT";

  const sessionRole = mapAccountTypeToSessionRole(normalizedType);

  let branchId: string | null = null;
  let branchName: string | null = null;

  if (sessionRole === "CANTEEN_MANAGER" || sessionRole === "CAFETERIA_STAFF") {
    const resolvedBranch =
      customer.branch ??
      (await resolveManagerBranch(customer.id, customer.branchId, customer.department));
    if (!resolvedBranch) {
      return {
        ok: false,
        error:
          "This canteen account is not assigned to an active canteen.",
      };
    }
    branchId = resolvedBranch.id;
    branchName = resolvedBranch.name;
  }

  const token = signSessionToken({
    customerId: customer.id,
    name: customer.name,
    identifier,
    channel,
    role: sessionRole,
    branchId,
    branchName,
    department: customer.department ?? null,
  });

  return {
    ok: true,
    token,
    customer: {
      id: customer.id,
      name: customer.name,
      accountType: normalizedType,
      email: customer.email,
      phone: customer.phone,
      studentOrStaffId: customer.studentOrStaffId,
      rollNumber: customer.rollNumber,
      department: customer.department,
      semester: customer.semester,
      branchId,
      branchName,
      walletBalance: customer.walletBalance,
      loyaltyPoints: customer.loyaltyPoints,
    },
  };
}
