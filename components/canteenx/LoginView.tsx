"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  BookOpen,
  Building2,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  GraduationCap,
  Hash,
  IdCard,
  Info,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Store,
  User,
  UserCheck,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { AccountType, SessionUser } from "@/types/user";
import { UniversityLogo } from "./UniversityLogo";

interface LoginViewProps {
  onSuccess: (user: SessionUser) => void;
  onClose?: () => void;
  variant?: "page" | "modal" | "inline";
}

interface PortalMeta {
  type: AccountType;
  label: string;
  subtitle: string;
  gradient: string;
  glow: string;
  selfSignup: boolean;
  provisioningNote?: string;
  defaultChannel: "phone" | "email";
  icon: React.ComponentType<{ className?: string }>;
}

const PORTAL_DOMAINS: PortalMeta[] = [
  {
    type: "STUDENT",
    label: "Student Portal",
    subtitle: "Pre-order meals, QR pickup & campus dining",
    gradient: "from-[#FF512F] via-[#F96D2F] to-[#FF8A00]",
    glow: "shadow-md shadow-orange-500/25 hover:shadow-lg hover:shadow-orange-500/35",
    selfSignup: true,
    defaultChannel: "phone",
    icon: GraduationCap,
  },
  {
    type: "FACULTY",
    label: "Faculty / Staff Portal",
    subtitle: "Express campus dining & staff orders",
    gradient: "from-[#E11D48] via-[#EC4899] to-[#F43F5E]",
    glow: "shadow-md shadow-rose-500/25 hover:shadow-lg hover:shadow-rose-500/35",
    selfSignup: true,
    defaultChannel: "phone",
    icon: IdCard,
  },
  {
    type: "CANTEEN_MANAGER",
    label: "Canteen Management",
    subtitle: "Menu, photos, tables, inventory & IST hours",
    gradient: "from-[#0D9488] via-[#0EA5A4] to-[#0284C7]",
    glow: "shadow-md shadow-teal-500/25 hover:shadow-lg hover:shadow-teal-500/35",
    selfSignup: false,
    provisioningNote:
      "Credentials are created by Admin when adding or configuring your canteen.",
    defaultChannel: "email",
    icon: UtensilsCrossed,
  },
  {
    type: "CAFETERIA_STAFF",
    label: "Cafeteria Management",
    subtitle: "Kitchen display, prep queue & table counter",
    gradient: "from-[#9333EA] via-[#A855F7] to-[#C026D3]",
    glow: "shadow-md shadow-fuchsia-500/25 hover:shadow-lg hover:shadow-fuchsia-500/35",
    selfSignup: false,
    provisioningNote:
      "Counter & kitchen logins are set by your Canteen Manager inside Canteen Settings.",
    defaultChannel: "email",
    icon: Store,
  },
  {
    type: "ADMIN",
    label: "Admin Portal",
    subtitle: "Manage canteens, manager logins & departments",
    gradient: "from-[#4F46E5] via-[#6366F1] to-[#7C3AED]",
    glow: "shadow-md shadow-indigo-500/25 hover:shadow-lg hover:shadow-indigo-500/35",
    selfSignup: true,
    defaultChannel: "email",
    icon: Shield,
  },
];

const DEPARTMENTS = [
  "Computer Science & Engineering (CSE)",
  "Electronics & Communication (ECE)",
  "Information Technology (IT)",
  "Mechanical Engineering (ME)",
  "Civil Engineering (CE)",
  "Electrical Engineering (EE)",
  "Biotechnology",
  "BCA",
  "MCA",
  "BBA",
  "MBA",
  "Agriculture",
  "Hospitality & Hotel Administration",
  "Other",
];

const SEMESTERS = [
  "1st Semester",
  "2nd Semester",
  "3rd Semester",
  "4th Semester",
  "5th Semester",
  "6th Semester",
  "7th Semester",
  "8th Semester",
];

export function LoginView({
  onSuccess,
  onClose,
  variant = "page",
}: LoginViewProps) {
  const [portalSelected, setPortalSelected] = useState(false);
  const [showDomainInfo, setShowDomainInfo] = useState(false);
  const [legalNotice, setLegalNotice] = useState<"terms" | "privacy" | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [accountType, setAccountType] = useState<AccountType>("STUDENT");
  const [channel, setChannel] = useState<"email" | "phone">("phone");
  const [identifier, setIdentifier] = useState("");
  const [signupPhone, setSignupPhone] = useState("");
  const [signupEmail, setSignupEmail] = useState("");

  // Create Account fields
  const [fullName, setFullName] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [department, setDepartment] = useState("");
  const [semester, setSemester] = useState("");
  const [staffId, setStaffId] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Login OTP step state
  const [step, setStep] = useState<"input" | "otp">("input");
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [maskedIdentifier, setMaskedIdentifier] = useState("");
  const [liveServerOtp, setLiveServerOtp] = useState<string | null>(null);
  const [deliveryLabel, setDeliveryLabel] = useState("SMS Gateway");
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [departments, setDepartments] = useState<string[]>(DEPARTMENTS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    fetch("/api/departments")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.departments) && data.departments.length > 0) {
          setDepartments(
            data.departments.map((d: { name: string }) => d.name)
          );
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [secondsLeft]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setInterval(() => {
      setResendCooldown((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [resendCooldown]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = (event: PopStateEvent) => {
      const stage = event.state?.cxAuthStage as string | undefined;
      if (stage === "otp") {
        setPortalSelected(true);
        setStep("otp");
      } else if (stage === "input") {
        setPortalSelected(true);
        setStep("input");
        setError(null);
        setLiveServerOtp(null);
      } else {
        setPortalSelected(false);
        setStep("input");
        setError(null);
        setLiveServerOtp(null);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const activePortal =
    PORTAL_DOMAINS.find((p) => p.type === accountType) ?? PORTAL_DOMAINS[0];

  function selectPortal(portal: PortalMeta) {
    setAccountType(portal.type);
    setChannel(portal.defaultChannel);
    setAuthMode("login");
    setIdentifier("");
    setPassword("");
    setConfirmPassword("");
    setError(null);
    setSuccessMsg(null);
    setStep("input");
    setPortalSelected(true);
    if (
      typeof window !== "undefined" &&
      window.history.state?.cxAuthStage !== "input"
    ) {
      window.history.pushState(
        {
          ...(window.history.state || {}),
          cxAuthStage: "input",
          cxPortal: portal.type,
        },
        "",
        window.location.href
      );
    }
  }

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  async function handleCreateAccount(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!fullName.trim()) {
      setError(`Please enter your full name for ${activePortal.label}.`);
      return;
    }

    if (accountType === "STUDENT") {
      if (!rollNumber.trim()) {
        setError("Please enter Student Roll No.");
        return;
      }
      if (!department) {
        setError("Please choose your Department.");
        return;
      }
      if (!semester) {
        setError("Please choose your Semester.");
        return;
      }
    }

    if (accountType === "FACULTY" && !department) {
      setError("Please choose your Department.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Password and Confirm Password do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register",
          accountType,
          name: fullName.trim(),
          phone: signupPhone,
          email: signupEmail,
          password,
          confirmPassword,
          rollNumber:
            accountType === "STUDENT" ? rollNumber.trim() || undefined : undefined,
          department:
            accountType === "STUDENT" || accountType === "FACULTY"
              ? department || undefined
              : undefined,
          semester:
            accountType === "STUDENT" ? semester || undefined : undefined,
          studentOrStaffId:
            accountType === "STUDENT"
              ? rollNumber.trim() || undefined
              : staffId.trim() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to create account.");
        return;
      }

      setAuthMode("login");
      setChannel(activePortal.defaultChannel);
      setIdentifier(
        activePortal.defaultChannel === "email"
          ? data.email || signupEmail
          : data.phone || signupPhone
      );
      setPassword("");
      setConfirmPassword("");
      setSuccessMsg(
        "Account created successfully! Enter your password to receive your 6-digit OTP."
      );
    } catch {
      setError("Network error while creating account. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLoginPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!password) {
      setError("Please enter your password.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login-password",
          accountType,
          channel,
          identifier,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials.");
        return;
      }

      setMaskedIdentifier(data.maskedIdentifier || identifier);
      setLiveServerOtp(data.deliveredOtp ?? null);
      setDeliveryLabel(data.deliveryChannelLabel || "OTP Delivery");
      setSecondsLeft(data.expiresInSeconds ?? 300);
      setResendCooldown(15);
      setOtpDigits(["", "", "", "", "", ""]);
      setStep("otp");
      if (
        typeof window !== "undefined" &&
        window.history.state?.cxAuthStage !== "otp"
      ) {
        window.history.pushState(
          {
            ...(window.history.state || {}),
            cxAuthStage: "otp",
            cxPortal: accountType,
          },
          "",
          window.location.href
        );
      }

      setTimeout(() => {
        otpRefs.current[0]?.focus();
      }, 60);
    } catch {
      setError("Network error while verifying credentials.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login-password",
          accountType,
          channel,
          identifier,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to resend OTP.");
        return;
      }

      setLiveServerOtp(data.deliveredOtp ?? null);
      setSecondsLeft(data.expiresInSeconds ?? 300);
      setResendCooldown(15);
      setOtpDigits(["", "", "", "", "", ""]);
      otpRefs.current[0]?.focus();
    } catch {
      setError("Network error while resending OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    const otp = otpDigits.join("");
    if (otp.length !== 6) {
      setError("Please enter all 6 digits of your OTP.");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify-otp",
          channel,
          identifier,
          otp,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid OTP. Please check and try again.");
        return;
      }

      onSuccess(data.user);
    } catch {
      setError("Network error while verifying OTP.");
    } finally {
      setLoading(false);
    }
  }

  function handleOtpChange(index: number, value: string) {
    const clean = value.replace(/\D/g, "");
    if (!clean) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }

    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      chars.forEach((ch, idx) => {
        next[idx] = ch;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(chars.length, 5);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  }

  function handleOtpKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  }

  function fillLiveOtp() {
    if (!liveServerOtp) return;
    setOtpDigits(liveServerOtp.split("").slice(0, 6));
    setError(null);
  }

  const ActiveIcon = activePortal.icon;

  const card = (
    <div
      className={`relative z-10 w-full bg-white text-[#141728] ${
        variant === "inline"
          ? "rounded-2xl sm:rounded-3xl border border-slate-200/90 p-4 sm:p-5 lg:p-6 shadow-xl"
          : "max-h-[92dvh] max-w-md overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 sm:p-7 shadow-2xl"
      }`}
    >
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          aria-label="Close sign in"
        >
          <X className="h-5 w-5" />
        </button>
      )}

      {!portalSelected ? (
        /* STAGE 1: Official Authorization Domain Selector */
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <img
              src="/images/brand/tnu-logo.png"
              alt="AmbujaNeotia — The Neotia University"
              className="h-10 sm:h-11 w-auto object-contain"
            />
            <button
              type="button"
              onClick={() => setShowDomainInfo((v) => !v)}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-500 transition hover:bg-slate-100 hover:text-[#141728] cursor-pointer"
              aria-label="Authorization domain info"
              title="About authorization domains"
            >
              <Info className="h-4 w-4" />
            </button>
          </div>

          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#FC8019]">
              CanteenX Access Gate
            </p>
            <h2 className="mt-0.5 text-lg sm:text-xl font-extrabold leading-snug text-[#141728]">
              Select your official authorization domain to continue.
            </h2>
          </div>

          {showDomainInfo && (
            <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-3 text-[11px] text-indigo-950">
              <strong>Role-Isolated Portals:</strong> Each domain opens a dedicated
              workspace secured with salted passwords and dynamic single-use 6-digit
              OTP verification.
            </div>
          )}

          <div className="space-y-2 pt-0.5 sm:space-y-2.5 sm:pt-1">
            {PORTAL_DOMAINS.map((portal) => {
              const Icon = portal.icon;
              return (
                <button
                  key={portal.type}
                  type="button"
                  onClick={() => selectPortal(portal)}
                  className={`group flex w-full items-center justify-between gap-2.5 sm:gap-3 rounded-full bg-gradient-to-r ${portal.gradient} ${portal.glow} px-3 py-2 sm:px-3.5 sm:py-2.5 text-left text-white ring-1 ring-inset ring-white/25 transition-all duration-150 hover:-translate-y-0.5 hover:brightness-105 active:scale-[0.99] cursor-pointer`}
                >
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full bg-white/20 ring-1 ring-white/25 backdrop-blur-xs shadow-inner">
                      <Icon className="h-4 w-4 text-white" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs sm:text-sm font-extrabold leading-tight tracking-tight">
                        {portal.label}
                      </p>
                      <p className="truncate text-[10px] font-medium text-white/90">
                        {portal.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-full bg-white/15 transition-all group-hover:translate-x-0.5 group-hover:bg-white/25">
                    <ChevronRight className="h-4 w-4 text-white" />
                  </span>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5 border-t border-slate-100 pt-3 text-center">
            <p className="flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>Official campus dining portal • Safe &amp; encrypted sign-in</span>
            </p>
            <p className="text-[11px] leading-relaxed text-slate-400">
              By continuing, you agree to CanteenX&apos;s{" "}
              <button
                type="button"
                onClick={() =>
                  setLegalNotice((v) => (v === "terms" ? null : "terms"))
                }
                className="font-semibold text-slate-600 underline decoration-slate-300 underline-offset-2 hover:text-[#FC8019] cursor-pointer"
              >
                Terms of Service
              </button>{" "}
              and{" "}
              <button
                type="button"
                onClick={() =>
                  setLegalNotice((v) => (v === "privacy" ? null : "privacy"))
                }
                className="font-semibold text-slate-600 underline decoration-slate-300 underline-offset-2 hover:text-[#FC8019] cursor-pointer"
              >
                Privacy Policy
              </button>
              .
            </p>
            {legalNotice && (
              <div className="mt-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-[11px] text-slate-600">
                {legalNotice === "terms" ? (
                  <span>
                    <strong className="text-[#141728]">Terms of Service:</strong>{" "}
                    Campus dining accounts are for authorized students, faculty, and
                    canteen staff. Pre-orders and QR passes are valid for the selected
                    campus canteen session.
                  </span>
                ) : (
                  <span>
                    <strong className="text-[#141728]">Privacy Policy:</strong> Your
                    mobile number, campus email, and order history are encrypted and used
                    strictly for authentication, order alerts, and pickup verification.
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      ) : step === "input" ? (
        /* STAGE 2: Selected Domain Login / Create Account */
        <form
          onSubmit={
            authMode === "signup" ? handleCreateAccount : handleLoginPassword
          }
          className="space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UniversityLogo variant="emblem" surface="light" />
              <button
                type="button"
                onClick={() => {
                  if (
                    typeof window !== "undefined" &&
                    window.history.state?.cxAuthStage === "input"
                  ) {
                    window.history.back();
                    return;
                  }
                  setPortalSelected(false);
                  setError(null);
                  setSuccessMsg(null);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-100 hover:text-[#141728] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>All Portals</span>
              </button>
            </div>

            <span
              className={`inline-flex max-w-full items-center gap-1.5 rounded-full bg-gradient-to-r ${activePortal.gradient} px-3 py-1 text-[11px] font-extrabold text-white shadow-xs`}
            >
              <ActiveIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{activePortal.label}</span>
            </span>
          </div>

          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight text-[#141728]">
                {authMode === "login" ? "Login" : "Create Account"}
              </h2>
              {activePortal.selfSignup ? (
                <p className="mt-1 text-xs sm:text-sm text-slate-500">
                  or{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode(authMode === "login" ? "signup" : "login");
                      setError(null);
                      setSuccessMsg(null);
                      setPassword("");
                      setConfirmPassword("");
                    }}
                    className="font-bold text-[#FC8019] hover:text-[#E45A1E] hover:underline cursor-pointer"
                  >
                    {authMode === "login"
                      ? `create a ${activePortal.label} account`
                      : "login to your account"}
                  </button>
                </p>
              ) : (
                <p className="mt-1 text-xs text-slate-500">
                  {activePortal.provisioningNote}
                </p>
              )}
              <div className="mt-2.5 h-0.5 w-8 rounded-full bg-[#141728]" />
            </div>
          </div>

          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
              {successMsg}
            </div>
          )}

          {/* Create Account: Role-specific Profile Fields */}
          {authMode === "signup" && activePortal.selfSignup && (
            <div className="space-y-3">
              {accountType === "STUDENT" && (
                <div className="space-y-3 rounded-2xl border border-orange-100 bg-[#FFF9F4] p-3.5">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor={`student-name-${variant}`}
                        className="block text-[11px] font-bold text-slate-700"
                      >
                        Student Name *
                      </label>
                      <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-3 text-slate-400">
                          <User className="h-3.5 w-3.5" />
                        </span>
                        <input
                          id={`student-name-${variant}`}
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g. Aarav Sharma"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs sm:text-sm font-medium text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#FC8019]"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`student-roll-${variant}`}
                        className="block text-[11px] font-bold text-slate-700"
                      >
                        Roll No. *
                      </label>
                      <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-3 text-slate-400">
                          <Hash className="h-3.5 w-3.5" />
                        </span>
                        <input
                          id={`student-roll-${variant}`}
                          type="text"
                          required
                          value={rollNumber}
                          onChange={(e) => setRollNumber(e.target.value)}
                          placeholder="e.g. 22CSE045"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs sm:text-sm font-medium text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#FC8019]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor={`student-dept-${variant}`}
                        className="block text-[11px] font-bold text-slate-700"
                      >
                        Department *
                      </label>
                      <Select
                        id={`student-dept-${variant}`}
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="h-10 text-xs"
                      >
                        <option value="">Choose Department</option>
                        {departments.map((dept) => (
                          <option key={dept} value={dept}>
                            {dept}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`student-sem-${variant}`}
                        className="block text-[11px] font-bold text-slate-700"
                      >
                        Semester *
                      </label>
                      <Select
                        id={`student-sem-${variant}`}
                        value={semester}
                        onChange={(e) => setSemester(e.target.value)}
                        className="h-10 text-xs"
                      >
                        <option value="">Choose Semester</option>
                        {SEMESTERS.map((sem) => (
                          <option key={sem} value={sem}>
                            {sem}
                          </option>
                        ))}
                      </Select>
                    </div>
                  </div>
                </div>
              )}

              {accountType === "FACULTY" && (
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label
                        htmlFor={`staff-name-${variant}`}
                        className="block text-[11px] font-bold text-slate-700"
                      >
                        Faculty Name *
                      </label>
                      <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-3 text-slate-400">
                          <UserCheck className="h-3.5 w-3.5" />
                        </span>
                        <input
                          id={`staff-name-${variant}`}
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="e.g. Dr. R. Sen"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs sm:text-sm font-medium text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#FC8019]"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label
                        htmlFor={`staff-id-${variant}`}
                        className="block text-[11px] font-bold text-slate-700"
                      >
                        Faculty ID
                      </label>
                      <div className="relative flex items-center">
                        <span className="pointer-events-none absolute left-3 text-slate-400">
                          <IdCard className="h-3.5 w-3.5" />
                        </span>
                        <input
                          id={`staff-id-${variant}`}
                          type="text"
                          value={staffId}
                          onChange={(e) => setStaffId(e.target.value)}
                          placeholder="e.g. FAC-104"
                          className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs sm:text-sm font-medium text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#FC8019]"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`staff-dept-${variant}`}
                      className="block text-[11px] font-bold text-slate-700"
                    >
                      Department *
                    </label>
                    <Select
                      id={`staff-dept-${variant}`}
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="h-10 text-xs"
                    >
                      <option value="">Choose Department</option>
                      {departments.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              )}

              {accountType === "ADMIN" && (
                <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-3.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor={`exec-name-${variant}`}
                      className="block text-[11px] font-bold text-slate-700"
                    >
                      Admin Name *
                    </label>
                    <div className="relative flex items-center">
                      <span className="pointer-events-none absolute left-3 text-slate-400">
                        <User className="h-3.5 w-3.5" />
                      </span>
                      <input
                        id={`exec-name-${variant}`}
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Canteen Admin"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs sm:text-sm font-medium text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#FC8019]"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor={`exec-id-${variant}`}
                      className="block text-[11px] font-bold text-slate-700"
                    >
                      Admin / Staff ID
                    </label>
                    <div className="relative flex items-center">
                      <span className="pointer-events-none absolute left-3 text-slate-400">
                        <IdCard className="h-3.5 w-3.5" />
                      </span>
                      <input
                        id={`exec-id-${variant}`}
                        type="text"
                        value={staffId}
                        onChange={(e) => setStaffId(e.target.value)}
                        placeholder="e.g. ADM-001"
                        className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs sm:text-sm font-medium text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#FC8019]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {authMode === "signup" ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <label
                  htmlFor={`signup-phone-${variant}`}
                  className="block text-xs font-bold text-slate-600"
                >
                  Mobile Number *
                </label>
                <div className="flex h-11 overflow-hidden rounded-xl border border-slate-200 bg-white transition focus-within:border-[#FC8019] focus-within:ring-3 focus-within:ring-[#FC8019]/15">
                  <div className="flex items-center gap-1 border-r border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-[#141728]">
                    <span>+91</span>
                  </div>
                  <input
                    id={`signup-phone-${variant}`}
                    type="tel"
                    inputMode="numeric"
                    required
                    value={signupPhone}
                    onChange={(e) => setSignupPhone(e.target.value)}
                    placeholder="98765 43210"
                    className="h-full min-w-0 flex-1 px-3 text-xs sm:text-sm font-semibold text-[#141728] placeholder:font-normal placeholder:text-slate-400 outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={`signup-email-${variant}`}
                  className="block text-xs font-bold text-slate-600"
                >
                  Gmail / Email *
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3 text-slate-400">
                    <Mail className="h-4 w-4" />
                  </span>
                  <input
                    id={`signup-email-${variant}`}
                    type="email"
                    inputMode="email"
                    required
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    placeholder="yourname@gmail.com"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs sm:text-sm font-semibold text-[#141728] placeholder:font-normal placeholder:text-slate-400 outline-none transition focus:border-[#FC8019] focus:ring-3 focus:ring-[#FC8019]/15"
                  />
                </div>
              </div>
            </div>
          ) : (
            <>
              {activePortal.selfSignup ? (
                <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setChannel("phone");
                      setIdentifier("");
                      setError(null);
                    }}
                    className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                      channel === "phone"
                        ? "bg-white text-[#141728] shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Phone className="h-3.5 w-3.5 text-[#FC8019]" />
                    Mobile Number
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChannel("email");
                      setIdentifier("");
                      setError(null);
                    }}
                    className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                      channel === "email"
                        ? "bg-white text-[#141728] shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5 text-[#E23744]" />
                    Gmail / Email
                  </button>
                </div>
              ) : null}

              <div className="space-y-1">
                <label
                  htmlFor={`login-identifier-${variant}`}
                  className="block text-xs font-bold text-slate-600"
                >
                  {channel === "phone"
                    ? "Mobile Number *"
                    : accountType === "CANTEEN_MANAGER"
                    ? "Canteen Email ID *"
                    : accountType === "CAFETERIA_STAFF"
                    ? "Cafeteria Email ID *"
                    : "Gmail / Email Address *"}
                </label>

                {channel === "phone" ? (
                  <div className="flex h-11 overflow-hidden rounded-xl border border-slate-200 bg-white transition focus-within:border-[#FC8019] focus-within:ring-3 focus-within:ring-[#FC8019]/15">
                    <div className="flex items-center gap-1.5 border-r border-slate-200 bg-slate-50 px-3 text-xs font-bold text-[#141728]">
                      <span>🇮🇳</span>
                      <span>+91</span>
                    </div>
                    <input
                      id={`login-identifier-${variant}`}
                      type="tel"
                      inputMode="numeric"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="98765 43210"
                      className="h-full flex-1 px-3.5 text-sm font-semibold text-[#141728] placeholder:font-normal placeholder:text-slate-400 outline-none"
                    />
                  </div>
                ) : (
                  <div className="relative flex items-center">
                    <span className="pointer-events-none absolute left-3.5 text-slate-400">
                      <Mail className="h-4 w-4" />
                    </span>
                    <input
                      id={`login-identifier-${variant}`}
                      type="email"
                      inputMode="email"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="yourname@gmail.com"
                      className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm font-semibold text-[#141728] placeholder:font-normal placeholder:text-slate-400 outline-none transition focus:border-[#FC8019] focus:ring-3 focus:ring-[#FC8019]/15"
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {/* Password Field */}
          <div className={authMode === "signup" ? "grid grid-cols-1 gap-2.5 sm:grid-cols-2" : "space-y-1"}>
            <div className="space-y-1">
              <label
                htmlFor={`auth-password-${variant}`}
                className="block text-xs font-bold text-slate-600"
              >
                {authMode === "signup" ? "Create Password *" : "Password *"}
              </label>
              <div className="relative flex items-center">
                <span className="pointer-events-none absolute left-3 text-slate-400">
                  <KeyRound className="h-4 w-4" />
                </span>
                <input
                  id={`auth-password-${variant}`}
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={authMode === "signup" ? "Min 6 characters" : "Enter password"}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm font-medium text-[#141728] placeholder:text-slate-400 outline-none transition focus:border-[#FC8019] focus:ring-3 focus:ring-[#FC8019]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {authMode === "signup" && (
              <div className="space-y-1">
                <label
                  htmlFor={`auth-confirm-password-${variant}`}
                  className="block text-xs font-bold text-slate-600"
                >
                  Confirm Password *
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-3 text-slate-400">
                    <Lock className="h-4 w-4" />
                  </span>
                  <input
                    id={`auth-confirm-password-${variant}`}
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm font-medium text-[#141728] placeholder:text-slate-400 outline-none transition focus:border-[#FC8019] focus:ring-3 focus:ring-[#FC8019]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label="Toggle confirm password visibility"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <Button
            type="submit"
            size="lg"
            isLoading={loading}
            className="h-11 w-full rounded-xl bg-gradient-to-r from-[#FC8019] to-[#F96D2F] text-sm font-extrabold uppercase tracking-wider shadow-md shadow-[#FC8019]/25 hover:from-[#EB710D] hover:to-[#E45A1E]"
          >
            <span>
              {authMode === "signup"
                ? "Create Account"
                : "Verify Password & Get OTP"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>
      ) : (
        /* STAGE 3: Dynamic 6-digit OTP Verification */
        <form onSubmit={handleVerifyOtp} className="space-y-5">
          <div className="flex items-start justify-between gap-3 pr-6">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                Password Matched • 6-Digit OTP
              </div>
              <h2 className="mt-2 text-2xl font-extrabold text-[#141728]">
                Enter 6-Digit OTP
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Enter the dynamic 6-digit OTP sent to{" "}
                <strong className="text-[#141728]">{maskedIdentifier}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (
                  typeof window !== "undefined" &&
                  window.history.state?.cxAuthStage === "otp"
                ) {
                  window.history.back();
                  return;
                }
                setStep("input");
                setError(null);
                setLiveServerOtp(null);
              }}
              className="text-xs font-bold text-[#FC8019] hover:underline cursor-pointer"
            >
              Back
            </button>
          </div>

          <div>
            <div className="grid grid-cols-6 gap-1.5 sm:gap-2.5">
              {otpDigits.map((digit, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  aria-label={`OTP digit ${idx + 1}`}
                  className="h-11 sm:h-13 w-full rounded-xl border-2 border-slate-200 bg-slate-50 text-center text-base sm:text-xl font-extrabold text-[#141728] outline-none transition focus:border-[#FC8019] focus:bg-white focus:ring-3 focus:ring-[#FC8019]/15"
                />
              ))}
            </div>

            <div className="mt-3 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500">
                {secondsLeft > 0 ? (
                  <>
                    Valid for{" "}
                    <strong className="text-[#141728]">
                      {formatTimer(secondsLeft)}
                    </strong>
                  </>
                ) : (
                  <span className="font-semibold text-rose-600">
                    OTP expired
                  </span>
                )}
              </span>

              <button
                type="button"
                disabled={resendCooldown > 0 || loading}
                onClick={handleResendOtp}
                className="inline-flex items-center gap-1 font-bold text-[#FC8019] disabled:text-slate-400 cursor-pointer disabled:cursor-not-allowed"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {resendCooldown > 0
                  ? `Resend in ${resendCooldown}s`
                  : "Resend New OTP"}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <Button
            type="submit"
            size="lg"
            isLoading={loading}
            className="h-12 w-full rounded-xl bg-gradient-to-r from-[#FC8019] to-[#F96D2F] text-sm font-extrabold uppercase tracking-wider shadow-md shadow-[#FC8019]/25"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Verify OTP &amp; Login</span>
          </Button>
        </form>
      )}
    </div>
  );

  const liveOtpBanner =
    step === "otp" && liveServerOtp ? (
      <div className="fixed top-4 right-4 left-4 sm:left-auto z-[60] mx-auto sm:mx-0 max-w-sm rounded-2xl border border-emerald-400/30 bg-[#1B2038]/95 p-4 text-white shadow-2xl backdrop-blur-md">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
            <BellRing className="h-5 w-5" />
          </div>
          <div className="flex-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-emerald-300">
                {deliveryLabel} • New OTP
              </span>
              <span className="text-[10px] text-slate-400">Just now</span>
            </div>
            <p className="mt-1 text-slate-200">
              Your dynamic 6-digit login OTP is{" "}
              <strong className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-sm tracking-widest text-[#FC8019]">
                {liveServerOtp}
              </strong>
            </p>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[10px] text-slate-400">
                Changes every login • Single-use
              </span>
              <button
                type="button"
                onClick={fillLiveOtp}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FC8019] px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-[#E45A1E] cursor-pointer"
              >
                <Sparkles className="h-3 w-3" />
                Auto-fill
              </button>
            </div>
          </div>
        </div>
      </div>
    ) : null;

  if (variant === "inline") {
    return (
      <>
        {liveOtpBanner}
        {card}
      </>
    );
  }

  if (variant === "modal") {
    return (
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 p-0 sm:p-4 backdrop-blur-xs">
        {liveOtpBanner}
        {card}
      </div>
    );
  }

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-x-clip bg-[#131629] px-4 py-8 sm:py-10">
      {liveOtpBanner}
      {card}
    </div>
  );
}
