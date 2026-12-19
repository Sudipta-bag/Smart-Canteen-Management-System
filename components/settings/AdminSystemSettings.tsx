"use client";

import React, { useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Headset,
  IndianRupee,
  KeyRound,
  Power,
  Save,
  ShieldCheck,
  Star,
  UserCheck,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { UpiRecommendationAdmin } from "@/components/settings/UpiRecommendationAdmin";
import { invalidateClientCache } from "@/lib/clientCache";

interface SettingsPayload {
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
}

interface AdminProfilePayload {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  studentOrStaffId: string | null;
}

export function AdminSystemSettings() {
  const [loading, setLoading] = useState(true);

  const [platformName, setPlatformName] = useState("CanteenX");
  const [universityName, setUniversityName] = useState("The Neotia University");
  const [helpDeskEmail, setHelpDeskEmail] = useState("canteen.helpdesk@tnu.in");
  const [helpDeskPhone, setHelpDeskPhone] = useState("+91 33 7100 0000");

  const [merchantUpiId, setMerchantUpiId] = useState("canteenx.campus@okicici");
  const [merchantPayeeName, setMerchantPayeeName] = useState("CanteenX");
  const [defaultGstPercent, setDefaultGstPercent] = useState("5");
  const [allowUpiPayment, setAllowUpiPayment] = useState(true);
  const [allowCashPayment, setAllowCashPayment] = useState(true);

  const [allowSelfRegistration, setAllowSelfRegistration] = useState(true);
  const [orderingEnabled, setOrderingEnabled] = useState(true);
  const [maintenanceMessage, setMaintenanceMessage] = useState(
    "Campus ordering is temporarily paused by administration."
  );
  const [allowReviews, setAllowReviews] = useState(true);

  const [savingSystem, setSavingSystem] = useState(false);
  const [sysError, setSysError] = useState<string | null>(null);
  const [sysMessage, setSysMessage] = useState<string | null>(null);

  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);

  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await fetch("/api/settings", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          settings?: SettingsPayload;
          adminProfile?: AdminProfilePayload | null;
        };
        if (data.settings) {
          setPlatformName(data.settings.platformName);
          setUniversityName(data.settings.universityName);
          setHelpDeskEmail(data.settings.helpDeskEmail);
          setHelpDeskPhone(data.settings.helpDeskPhone);
          setMerchantUpiId(data.settings.merchantUpiId);
          setMerchantPayeeName(data.settings.merchantPayeeName);
          setDefaultGstPercent(String(data.settings.defaultGstPercent ?? 5));
          setAllowUpiPayment(data.settings.allowUpiPayment);
          setAllowCashPayment(data.settings.allowCashPayment);
          setAllowSelfRegistration(data.settings.allowSelfRegistration);
          setOrderingEnabled(data.settings.orderingEnabled);
          setMaintenanceMessage(data.settings.maintenanceMessage);
          setAllowReviews(data.settings.allowReviews);
        }
        if (data.adminProfile) {
          setAdminName(data.adminProfile.name || "");
          setAdminEmail(data.adminProfile.email || "");
          setAdminPhone(data.adminProfile.phone || "");
        }
      } finally {
        setLoading(false);
      }
    }
    loadSettings();
  }, []);

  async function handleSaveSystem(e: React.FormEvent) {
    e.preventDefault();
    setSysError(null);
    setSysMessage(null);
    setSavingSystem(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "system",
          platformName: platformName.trim(),
          universityName: universityName.trim(),
          helpDeskEmail: helpDeskEmail.trim(),
          helpDeskPhone: helpDeskPhone.trim(),
          merchantUpiId: merchantUpiId.trim(),
          merchantPayeeName: merchantPayeeName.trim(),
          defaultGstPercent: Number(defaultGstPercent) || 0,
          allowUpiPayment,
          allowCashPayment,
          allowSelfRegistration,
          orderingEnabled,
          maintenanceMessage: maintenanceMessage.trim(),
          allowReviews,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSysError(data.error || "Unable to save system settings.");
        return;
      }
      invalidateClientCache("/api/settings");
      setSysMessage(
        "System settings saved and applied live across all campus portals."
      );
      window.dispatchEvent(new Event("canteen-updated"));
    } catch {
      setSysError("Network error while saving system settings.");
    } finally {
      setSavingSystem(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileError(null);
    setProfileMessage(null);
    setSavingProfile(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "profile",
          name: adminName.trim(),
          email: adminEmail.trim(),
          phone: adminPhone.trim(),
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setProfileError(data.error || "Unable to update admin account.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setProfileMessage(
        newPassword
          ? "Admin profile and password updated successfully."
          : "Admin profile details updated successfully."
      );
    } catch {
      setProfileError("Network error while updating admin profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-56 animate-pulse rounded-2xl bg-slate-200/70" />
        <div className="h-56 animate-pulse rounded-2xl bg-slate-200/70" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSaveSystem} className="space-y-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Card 1: Campus Identity & Help Desk */}
          <Card className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-[#F96D2F]">
                <Building2 className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#141728]">
                  Campus Identity &amp; Help Desk
                </h2>
                <p className="text-xs text-slate-500">
                  Shown live inside the Help Desk directory across login and storefront
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Input
                label="University / Institution Name *"
                value={universityName}
                onChange={(e) => setUniversityName(e.target.value)}
                required
              />
              <Input
                label="Platform Brand Name *"
                value={platformName}
                onChange={(e) => setPlatformName(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Input
                label="Help Desk Support Email *"
                type="email"
                value={helpDeskEmail}
                onChange={(e) => setHelpDeskEmail(e.target.value)}
                placeholder="canteen.helpdesk@tnu.in"
                required
              />
              <Input
                label="Help Desk Helpline Phone *"
                type="tel"
                value={helpDeskPhone}
                onChange={(e) => setHelpDeskPhone(e.target.value)}
                placeholder="+91 33 7100 0000"
                required
              />
            </div>

            <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Headset className="h-3.5 w-3.5 text-[#F96D2F]" />
              Students, faculty, and canteen staff see these contacts when opening Help Desk.
            </p>
          </Card>

          {/* Card 2: UPI Gateway & Tax Defaults */}
          <Card className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <IndianRupee className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#141728]">
                  UPI Gateway &amp; Payment Defaults
                </h2>
                <p className="text-xs text-slate-500">
                  Controls campus merchant UPI QR links, payment modes, and default GST
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <Input
                label="Merchant UPI ID (VPA) *"
                value={merchantUpiId}
                onChange={(e) => setMerchantUpiId(e.target.value)}
                placeholder="canteenx.campus@okicici"
                required
              />
              <Input
                label="Merchant Payee Name *"
                value={merchantPayeeName}
                onChange={(e) => setMerchantPayeeName(e.target.value)}
                placeholder="CanteenX"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3 items-end">
              <Input
                label="Default GST (%)"
                type="number"
                min={0}
                max={28}
                step="0.5"
                value={defaultGstPercent}
                onChange={(e) => setDefaultGstPercent(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setAllowUpiPayment((v) => !v)}
                className={`flex h-10 items-center justify-between rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                  allowUpiPayment
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-slate-50 text-slate-500"
                }`}
              >
                <span>UPI Payments</span>
                <span>{allowUpiPayment ? "ON" : "OFF"}</span>
              </button>
              <button
                type="button"
                onClick={() => setAllowCashPayment((v) => !v)}
                className={`flex h-10 items-center justify-between rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
                  allowCashPayment
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-slate-50 text-slate-500"
                }`}
              >
                <span>Cash Counter</span>
                <span>{allowCashPayment ? "ON" : "OFF"}</span>
              </button>
            </div>
          </Card>
        </div>

        {/* Card 3: Platform Access & Ordering Controls */}
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#141728]">
                Platform Access &amp; Ordering Governance
              </h2>
              <p className="text-xs text-slate-500">
                Real-time campus switches enforced across login signup, checkout, and reviews
              </p>
            </div>
            <Badge variant={orderingEnabled ? "success" : "warning"}>
              {orderingEnabled ? "Ordering Live" : "Maintenance Pause"}
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setOrderingEnabled((v) => !v)}
              className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
                orderingEnabled
                  ? "border-emerald-200 bg-emerald-50/70"
                  : "border-amber-200 bg-amber-50/70"
              }`}
            >
              <div>
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-[#141728]">
                  <Power
                    className={`h-4 w-4 ${
                      orderingEnabled ? "text-emerald-600" : "text-amber-600"
                    }`}
                  />
                  <span>Campus Ordering</span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {orderingEnabled
                    ? "Students & faculty can place orders"
                    : "All new checkout orders paused"}
                </p>
              </div>
              <Badge variant={orderingEnabled ? "success" : "warning"}>
                {orderingEnabled ? "Active" : "Paused"}
              </Badge>
            </button>

            <button
              type="button"
              onClick={() => setAllowSelfRegistration((v) => !v)}
              className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
                allowSelfRegistration
                  ? "border-emerald-200 bg-emerald-50/70"
                  : "border-slate-200 bg-slate-50"
              }`}
            >
              <div>
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-[#141728]">
                  <UserCheck
                    className={`h-4 w-4 ${
                      allowSelfRegistration ? "text-emerald-600" : "text-slate-400"
                    }`}
                  />
                  <span>Self-Registration</span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {allowSelfRegistration
                    ? "New student & faculty signup open"
                    : "Only existing users can sign in"}
                </p>
              </div>
              <Badge variant={allowSelfRegistration ? "success" : "default"}>
                {allowSelfRegistration ? "Open" : "Closed"}
              </Badge>
            </button>

            <button
              type="button"
              onClick={() => setAllowReviews((v) => !v)}
              className={`flex items-center justify-between gap-3 rounded-2xl border p-4 text-left transition cursor-pointer ${
                allowReviews
                  ? "border-emerald-200 bg-emerald-50/70"
                  : "border-slate-200 bg-slate-50"
              }`}
            >
              <div>
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-[#141728]">
                  <Star
                    className={`h-4 w-4 ${
                      allowReviews ? "text-amber-500" : "text-slate-400"
                    }`}
                  />
                  <span>Customer Reviews</span>
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {allowReviews
                    ? "Post-order ratings & feedback active"
                    : "New review submissions disabled"}
                </p>
              </div>
              <Badge variant={allowReviews ? "success" : "default"}>
                {allowReviews ? "Enabled" : "Off"}
              </Badge>
            </button>
          </div>

          <Input
            label="Maintenance / Pause Notice (shown to users when ordering is paused)"
            value={maintenanceMessage}
            onChange={(e) => setMaintenanceMessage(e.target.value)}
            placeholder="Campus ordering is temporarily paused by administration."
          />

          {sysError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {sysError}
            </div>
          )}
          {sysMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{sysMessage}</span>
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" size="lg" isLoading={savingSystem}>
              <Save className="h-4 w-4" />
              <span>Save System Settings</span>
            </Button>
          </div>
        </Card>
      </form>

      {/* Card 4: Admin Account & Password Security */}
      <form onSubmit={handleSaveProfile}>
        <Card className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <KeyRound className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#141728]">
                Admin Account &amp; Password Security
              </h2>
              <p className="text-xs text-slate-500">
                Update your administrator contact details or change your Admin Portal password
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <Input
              label="Admin Display Name *"
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              required
            />
            <Input
              label="Admin Email ID *"
              type="email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              required
            />
            <Input
              label="Mobile Number"
              type="tel"
              value={adminPhone}
              onChange={(e) => setAdminPhone(e.target.value)}
              placeholder="10-digit mobile number"
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3 border-t border-slate-100 pt-4">
            <Input
              label="Current Password (only to change password)"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
            />
            <Input
              label="New Password (min 6 chars)"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
            />
            <Input
              label="Confirm New Password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          {profileError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {profileError}
            </div>
          )}
          {profileMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{profileMessage}</span>
            </div>
          )}

          <div className="flex justify-end">
            <Button
              type="submit"
              variant="secondary"
              size="lg"
              isLoading={savingProfile}
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Update Admin Account</span>
            </Button>
          </div>
        </Card>
      </form>

      {/* Card 5: Dynamic UPI Recommendation & Monthly Campaign Manager */}
      <UpiRecommendationAdmin />
    </div>
  );
}
