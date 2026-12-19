import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession, SESSION_COOKIE_NAME } from "@/lib/auth";
import {
  mapAccountTypeToSessionRole,
  registerAccount,
  requestLoginOtp,
  verifyLoginOtp,
  verifyPasswordAndRequestOtp,
} from "@/services/authService";
import { AccountType } from "@/types/user";

export const dynamic = "force-dynamic";

const ALL_ACCOUNT_TYPES: AccountType[] = [
  "STUDENT",
  "FACULTY",
  "ADMIN",
  "CANTEEN_MANAGER",
  "CAFETERIA_STAFF",
  "UNIVERSITY",
  "DEPARTMENT",
  "ACCOUNTS",
];

function parseAccountType(raw: unknown): AccountType | undefined {
  return typeof raw === "string" && ALL_ACCOUNT_TYPES.includes(raw as AccountType)
    ? (raw as AccountType)
    : undefined;
}

export async function GET() {
  try {
    const noStoreHeaders = {
      "Cache-Control": "no-store, no-cache, must-revalidate",
    };
    const session = await getServerSession();
    if (!session) {
      return NextResponse.json(
        { authenticated: false, user: null },
        { headers: noStoreHeaders }
      );
    }

    const customer = await prisma.customer.findUnique({
      where: { id: session.customerId },
      select: {
        id: true,
        name: true,
        accountType: true,
        email: true,
        phone: true,
        studentOrStaffId: true,
        rollNumber: true,
        department: true,
        semester: true,
        branchId: true,
        branch: { select: { id: true, name: true } },
        walletBalance: true,
        loyaltyPoints: true,
      },
    });

    if (!customer) {
      const res = NextResponse.json(
        { authenticated: false, user: null },
        { headers: noStoreHeaders }
      );
      res.cookies.delete(SESSION_COOKIE_NAME);
      return res;
    }

    const accountType = (customer.accountType as AccountType) || "STUDENT";
    const isBranchScoped =
      accountType === "CANTEEN_MANAGER" || accountType === "CAFETERIA_STAFF";
    const resolvedBranchId = isBranchScoped
      ? customer.branch?.id ?? customer.branchId ?? session.branchId ?? null
      : null;
    const resolvedBranchName = isBranchScoped
      ? customer.branch?.name ?? session.branchName ?? customer.department ?? null
      : null;

    if (isBranchScoped && !resolvedBranchId) {
      return NextResponse.json(
        { authenticated: false, user: null },
        { headers: noStoreHeaders }
      );
    }

    return NextResponse.json(
      {
        authenticated: true,
        user: {
          customerId: customer.id,
          name: customer.name,
          accountType,
          identifier: session.identifier,
          channel: session.channel,
          role: mapAccountTypeToSessionRole(accountType),
          branchId: resolvedBranchId,
          branchName: resolvedBranchName,
          walletBalance: customer.walletBalance,
          loyaltyPoints: customer.loyaltyPoints,
          studentOrStaffId: customer.studentOrStaffId,
          rollNumber: customer.rollNumber,
          department: customer.department,
          semester: customer.semester,
        },
      },
      { headers: noStoreHeaders }
    );
  } catch (error) {
    console.error("Session check error:", error);
    return NextResponse.json({ authenticated: false, user: null }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const action = body?.action as
      | "register"
      | "login-password"
      | "request-otp"
      | "verify-otp";
    const channel = body?.channel === "email" ? "email" : "phone";
    const identifier = String(body?.identifier ?? "");

    if (action === "register") {
      const accountType: AccountType = parseAccountType(body?.accountType) ?? "STUDENT";

      if (accountType === "CANTEEN_MANAGER") {
        return NextResponse.json(
          {
            error:
              "Canteen Management accounts are created by Admin when adding or configuring a canteen.",
          },
          { status: 403 }
        );
      }
      if (accountType === "CAFETERIA_STAFF") {
        return NextResponse.json(
          {
            error:
              "Cafeteria Management accounts are created by your Canteen Manager inside Canteen Settings.",
          },
          { status: 403 }
        );
      }

      const result = await registerAccount({
        accountType,
        name: String(body?.name ?? ""),
        phone: String(body?.phone ?? ""),
        email: String(body?.email ?? ""),
        password: String(body?.password ?? ""),
        confirmPassword: String(body?.confirmPassword ?? ""),
        rollNumber:
          typeof body?.rollNumber === "string" ? body.rollNumber : undefined,
        department:
          typeof body?.department === "string" ? body.department : undefined,
        semester:
          typeof body?.semester === "string" ? body.semester : undefined,
        studentOrStaffId:
          typeof body?.studentOrStaffId === "string"
            ? body.studentOrStaffId
            : undefined,
      });

      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      return NextResponse.json(result, { status: 201 });
    }

    if (action === "login-password") {
      const password = String(body?.password ?? "");
      const accountType = parseAccountType(body?.accountType);

      const result = await verifyPasswordAndRequestOtp(
        identifier,
        channel,
        password,
        accountType
      );
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 401 });
      }
      return NextResponse.json(result);
    }

    if (action === "request-otp") {
      const result = await requestLoginOtp(identifier, channel);
      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      return NextResponse.json(result);
    }

    if (action === "verify-otp") {
      const otp = String(body?.otp ?? "");
      const result = await verifyLoginOtp(identifier, channel, otp);

      if (!result.ok || !result.token || !result.customer) {
        return NextResponse.json(
          { error: result.error || "OTP verification failed." },
          { status: 401 }
        );
      }

      const response = NextResponse.json({
        ok: true,
        user: {
          customerId: result.customer.id,
          name: result.customer.name,
          accountType: result.customer.accountType,
          identifier,
          channel,
          role: mapAccountTypeToSessionRole(result.customer.accountType),
          branchId: result.customer.branchId ?? null,
          branchName: result.customer.branchName ?? null,
          walletBalance: result.customer.walletBalance,
          loyaltyPoints: result.customer.loyaltyPoints,
          studentOrStaffId: result.customer.studentOrStaffId,
          rollNumber: result.customer.rollNumber,
          department: result.customer.department,
          semester: result.customer.semester,
        },
      });

      response.cookies.set(SESSION_COOKIE_NAME, result.token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });

      return response;
    }

    return NextResponse.json({ error: "Invalid auth action." }, { status: 400 });
  } catch (error) {
    console.error("Auth login error:", error);
    const message = error instanceof Error ? error.message : "";
    if (message.includes("Unique constraint")) {
      return NextResponse.json(
        { error: "An account with this mobile number, email, or ID already exists." },
        { status: 400 }
      );
    }
    if (message.includes("Unknown argument")) {
      return NextResponse.json(
        { error: "Database schema updated — please restart the dev server (npm run dev)." },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { error: "Unable to process login request." },
      { status: 500 }
    );
  }
}
