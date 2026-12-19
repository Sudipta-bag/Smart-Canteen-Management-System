"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Clock,
  ImagePlus,
  IndianRupee,
  Power,
  Save,
  Store,
  Trash2,
  Utensils,
} from "lucide-react";
import { AdminSystemSettings } from "@/components/settings/AdminSystemSettings";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { BranchIllustration } from "@/components/menu/FoodArtwork";
import { computeBranchStatus, getCurrentIstInfo } from "@/lib/istTime";
import { fetchAuthSession, invalidateClientCache } from "@/lib/clientCache";
import { prepareUploadImage } from "@/lib/clientImage";
import { BranchDTO } from "@/types/menu";
import { SessionUser } from "@/types/user";

export default function SettingsPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  const [branch, setBranch] = useState<BranchDTO | null>(null);
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [prepTimeLabel, setPrepTimeLabel] = useState("10-15 mins");
  const [themeColor, setThemeColor] = useState("peach");
  const [iconKey, setIconKey] = useState("school");
  const [image, setImage] = useState<string | null>(null);

  const [openTime, setOpenTime] = useState("08:00");
  const [closeTime, setCloseTime] = useState("21:00");
  const [manualIsOpen, setManualIsOpen] = useState(true);

  const [acceptDineIn, setAcceptDineIn] = useState(true);
  const [acceptTakeaway, setAcceptTakeaway] = useState(true);
  const [allowUpiPayment, setAllowUpiPayment] = useState(true);
  const [allowCashPayment, setAllowCashPayment] = useState(true);
  const [merchantUpiId, setMerchantUpiId] = useState("");
  const [merchantPayeeName, setMerchantPayeeName] = useState("");
  const [gstPercent, setGstPercent] = useState("5");
  const [packagingCharge, setPackagingCharge] = useState("0");

  const [cafeteriaName, setCafeteriaName] = useState("");
  const [cafeteriaEmail, setCafeteriaEmail] = useState("");
  const [cafeteriaPassword, setCafeteriaPassword] = useState("");

  const [istClock, setIstClock] = useState(() => getCurrentIstInfo().formatted);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function populateForm(b: BranchDTO) {
    setBranch(b);
    setName(b.name || "");
    setLocation(b.location || "");
    setDescription(b.description || "");
    setContactPhone(b.contactPhone || "");
    setPrepTimeLabel(b.prepTimeLabel || "10-15 mins");
    setThemeColor(b.themeColor || "peach");
    setIconKey(b.iconKey || "school");
    setImage(b.image || null);
    setOpenTime(b.openTime || "08:00");
    setCloseTime(b.closeTime || "21:00");
    setManualIsOpen(b.manualIsOpen ?? b.isOpen);
    setAcceptDineIn(b.acceptDineIn ?? true);
    setAcceptTakeaway(b.acceptTakeaway ?? true);
    setAllowUpiPayment(b.allowUpiPayment ?? true);
    setAllowCashPayment(b.allowCashPayment ?? true);
    setMerchantUpiId(b.merchantUpiId || "");
    setMerchantPayeeName(b.merchantPayeeName || "");
    setGstPercent(String(b.gstPercent ?? 5));
    setPackagingCharge(String(b.packagingCharge ?? 0));
    const cafStaff = b.managers?.[0];
    setCafeteriaName(cafStaff?.name || `${b.name} Kitchen`);
    setCafeteriaEmail(cafStaff?.email || "");
    setCafeteriaPassword("");
  }

  useEffect(() => {
    async function load() {
      try {
        const authData = await fetchAuthSession();
        const loggedUser: SessionUser | null =
          authData?.authenticated && authData?.user ? authData.user : null;
        setUser(loggedUser);

        if (
          loggedUser &&
          (loggedUser.role === "CANTEEN_MANAGER" ||
            loggedUser.accountType === "CANTEEN_MANAGER")
        ) {
          const branchRes = await fetch("/api/branches", { cache: "no-store" });
          if (branchRes.ok) {
            const branchData = await branchRes.json();
            if (branchData?.branches?.[0]) {
              populateForm(branchData.branches[0]);
            }
          }
        }
      } finally {
        setAuthLoaded(true);
      }
    }

    load();
    const timer = setInterval(() => {
      setIstClock(getCurrentIstInfo().formatted);
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const isManager =
    user?.role === "CANTEEN_MANAGER" ||
    user?.accountType === "CANTEEN_MANAGER";

  async function handlePhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !branch) return;
    setError(null);
    setMessage(null);
    setUploadingPhoto(true);
    try {
      const optimized = await prepareUploadImage(file);
      const formData = new FormData();
      formData.append("file", optimized);
      const uploadRes = await fetch("/api/branches/upload", {
        method: "POST",
        body: formData,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        setError(uploadData.error || "Unable to upload canteen photo.");
        return;
      }

      const patchRes = await fetch("/api/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: branch.id, image: uploadData.url }),
      });
      const patchData = await patchRes.json();
      if (!patchRes.ok) {
        setError(patchData.error || "Uploaded photo, but failed to save to canteen.");
        return;
      }
      if (patchData.branch) {
        populateForm(patchData.branch);
      } else {
        setImage(uploadData.url);
      }
      invalidateClientCache("/api/branches");
      setMessage("Canteen photo updated successfully!");
      window.dispatchEvent(new Event("canteen-updated"));
    } catch {
      setError("Network error while uploading canteen photo.");
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  }

  async function handleRemovePhoto() {
    if (!branch) return;
    setError(null);
    setMessage(null);
    setUploadingPhoto(true);
    try {
      const res = await fetch("/api/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: branch.id, image: null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to remove canteen photo.");
        return;
      }
      if (data.branch) populateForm(data.branch);
      invalidateClientCache("/api/branches");
      setMessage("Canteen photo removed.");
      window.dispatchEvent(new Event("canteen-updated"));
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!branch) return;
    setError(null);
    setMessage(null);
    setSaving(true);
    try {
      const res = await fetch("/api/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: branch.id,
          name,
          location,
          description,
          contactPhone,
          prepTimeLabel,
          themeColor,
          iconKey,
          image,
          openTime,
          closeTime,
          isOpen: manualIsOpen,
          acceptDineIn,
          acceptTakeaway,
          allowUpiPayment,
          allowCashPayment,
          merchantUpiId: merchantUpiId.trim() || null,
          merchantPayeeName: merchantPayeeName.trim() || null,
          gstPercent: Number(gstPercent),
          packagingCharge: Number(packagingCharge),
          ...(cafeteriaEmail.trim()
            ? {
                cafeteriaName: cafeteriaName.trim() || `${name} Kitchen`,
                cafeteriaEmail: cafeteriaEmail.trim(),
                ...(cafeteriaPassword ? { cafeteriaPassword } : {}),
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save canteen settings.");
        return;
      }
      if (data.branch) {
        populateForm(data.branch);
      }
      invalidateClientCache("/api/branches");
      await fetchAuthSession(true);
      setMessage("All canteen settings saved and live on the storefront!");
      window.dispatchEvent(new Event("canteen-updated"));
    } catch {
      setError("Network error while saving canteen settings.");
    } finally {
      setSaving(false);
    }
  }

  const liveStatus = computeBranchStatus({
    isOpen: manualIsOpen,
    openTime,
    closeTime,
  });

  return (
    <DashboardLayout
      title={isManager ? "Canteen Settings" : "System Settings"}
      subtitle={
        isManager && branch
          ? `Manage photo, IST operating hours, ordering & billing exclusively for ${branch.name}`
          : "Manage campus identity, Help Desk contacts, UPI defaults, ordering controls & Admin security"
      }
    >
      {!authLoaded ? (
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
      ) : isManager && branch ? (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          {/* Canteen Banner / Photo Card */}
          <Card className="overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12">
              <div className="group/canteen relative flex h-56 lg:h-auto lg:col-span-5 items-center justify-center overflow-hidden bg-gradient-to-br from-[#FFF1E8] via-[#FFE7D8] to-[#FFDCC7]">
                {image ? (
                  <img
                    src={image}
                    alt={name || branch.name}
                    className="h-full w-full object-cover transition-transform duration-300 group-hover/canteen:scale-105"
                  />
                ) : (
                  <BranchIllustration iconKey={iconKey} isOpen={liveStatus.isOpen} />
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handlePhotoPick}
                  className="hidden"
                />

                <div
                  className={`absolute inset-0 z-10 flex items-center justify-center bg-[#141728]/55 backdrop-blur-[2px] transition-opacity duration-200 ${
                    uploadingPhoto
                      ? "opacity-100"
                      : "opacity-0 group-hover/canteen:opacity-100 focus-within:opacity-100"
                  }`}
                >
                  <button
                    type="button"
                    disabled={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#141728] shadow-lg transition hover:bg-[#F96D2F] hover:text-white cursor-pointer"
                  >
                    <Camera className="h-4 w-4" />
                    <span>
                      {uploadingPhoto ? "Uploading Photo..." : "Change Canteen Photo"}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col justify-between p-5 sm:p-6 lg:col-span-7">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                      <Store className="h-3.5 w-3.5" />
                      {branch.name}
                    </span>
                    <Badge
                      variant={
                        liveStatus.isOpen
                          ? "success"
                          : liveStatus.autoClosedByTime
                          ? "warning"
                          : "danger"
                      }
                    >
                      {liveStatus.isOpen
                        ? "Open Now (IST)"
                        : liveStatus.autoClosedByTime
                        ? "Auto-Closed (Outside IST Hours)"
                        : "Manually Closed"}
                    </Badge>
                  </div>

                  <h2 className="mt-3 text-lg font-extrabold text-[#141728]">
                    Canteen Cover Photo
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Hover over the photo or click the button below to upload a new
                    canteen cover photo from File Explorer. Customers see this
                    photo when choosing canteens.
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    isLoading={uploadingPhoto}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlus className="h-4 w-4" />
                    <span>{image ? "Change Photo" : "Upload Canteen Photo"}</span>
                  </Button>

                  {image && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={uploadingPhoto}
                      onClick={handleRemovePhoto}
                    >
                      <Trash2 className="h-4 w-4 text-rose-600" />
                      <span className="text-rose-600">Remove Photo</span>
                    </Button>
                  )}

                  <span className="text-[11px] text-slate-400">
                    JPG, PNG, WebP or GIF • Max 5 MB
                  </span>
                </div>
              </div>
            </div>
          </Card>

          {/* Profile + IST Schedule + Ordering & Billing */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Canteen Profile */}
            <Card className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Store className="h-5 w-5 text-[#F96D2F]" />
                <h2 className="text-base font-extrabold text-[#141728]">
                  Canteen Profile &amp; Storefront
                </h2>
              </div>

              <Input
                label="Canteen Name *"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Main Block Cafeteria"
              />
              <Input
                label="Campus Location *"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Main Block, Ground Floor"
              />
              <Input
                label="Canteen Description / Tagline"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Freshly brewed chai, dosas & hot thalis"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Counter Contact Phone"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="e.g. 9876543210"
                />
                <Input
                  label="Estimated Prep Time"
                  value={prepTimeLabel}
                  onChange={(e) => setPrepTimeLabel(e.target.value)}
                  placeholder="e.g. 10-15 mins"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label="Card Theme"
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                >
                  <option value="peach">Warm Peach</option>
                  <option value="mint">Fresh Mint</option>
                  <option value="sky">Cool Sky</option>
                  <option value="lavender">Soft Lavender</option>
                </Select>
                <Select
                  label="Fallback Icon"
                  value={iconKey}
                  onChange={(e) => setIconKey(e.target.value)}
                >
                  <option value="school">Campus Cafeteria</option>
                  <option value="utensils">Dining Hall</option>
                  <option value="coffee">Cafe &amp; Snacks</option>
                  <option value="hostel">Hostel Mess</option>
                </Select>
              </div>
            </Card>

            {/* IST Hours + Ordering & Billing */}
            <div className="space-y-6">
              <Card className="p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="h-5 w-5 text-[#F96D2F]" />
                    <h2 className="text-base font-extrabold text-[#141728]">
                      Operating Hours (IST)
                    </h2>
                  </div>
                  <span className="rounded-lg bg-[#FFF1EA] px-2.5 py-1 text-xs font-extrabold text-[#F96D2F]">
                    {istClock}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Opening Time (IST) *"
                    type="time"
                    required
                    value={openTime}
                    onChange={(e) => setOpenTime(e.target.value)}
                  />
                  <Input
                    label="Closing Time (IST) *"
                    type="time"
                    required
                    value={closeTime}
                    onChange={(e) => setCloseTime(e.target.value)}
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
                  <div>
                    <p className="text-xs font-extrabold text-[#141728]">
                      Manual Storefront Switch
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Automatically closes outside {liveStatus.openHours} IST
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setManualIsOpen((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                      manualIsOpen
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    <span>{manualIsOpen ? "Accepting Orders" : "Force Closed"}</span>
                  </button>
                </div>
              </Card>

              <Card className="p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <Utensils className="h-5 w-5 text-indigo-600" />
                  <h2 className="text-base font-extrabold text-[#141728]">
                    Ordering Modes &amp; Billing
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-3 text-xs font-bold text-[#141728] cursor-pointer">
                    <span>Allow Dine-In Table Orders</span>
                    <input
                      type="checkbox"
                      checked={acceptDineIn}
                      onChange={(e) => setAcceptDineIn(e.target.checked)}
                      className="h-4 w-4 accent-[#F96D2F]"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-3 text-xs font-bold text-[#141728] cursor-pointer">
                    <span>Allow Counter Pickup</span>
                    <input
                      type="checkbox"
                      checked={acceptTakeaway}
                      onChange={(e) => setAcceptTakeaway(e.target.checked)}
                      className="h-4 w-4 accent-[#F96D2F]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-3 text-xs font-bold text-[#141728] cursor-pointer">
                    <span>Accept UPI Online Payments</span>
                    <input
                      type="checkbox"
                      checked={allowUpiPayment}
                      onChange={(e) => setAllowUpiPayment(e.target.checked)}
                      className="h-4 w-4 accent-[#F96D2F]"
                    />
                  </label>
                  <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-3 text-xs font-bold text-[#141728] cursor-pointer">
                    <span>Accept Cash on Counter</span>
                    <input
                      type="checkbox"
                      checked={allowCashPayment}
                      onChange={(e) => setAllowCashPayment(e.target.checked)}
                      className="h-4 w-4 accent-[#F96D2F]"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="Canteen UPI ID (VPA)"
                    value={merchantUpiId}
                    onChange={(e) => setMerchantUpiId(e.target.value)}
                    placeholder="Optional — uses campus UPI if blank"
                  />
                  <Input
                    label="Merchant Payee Name"
                    value={merchantPayeeName}
                    onChange={(e) => setMerchantPayeeName(e.target.value)}
                    placeholder={branch.name}
                  />
                </div>
                {allowUpiPayment && !merchantUpiId.trim() && (
                  <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-[11px] font-medium text-sky-800">
                    No custom VPA entered — UPI checkouts for <strong>{branch.name}</strong> will automatically route to the campus default UPI ID set in Admin System Settings.
                  </p>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="GST Tax Rate (%)"
                    type="number"
                    min={0}
                    max={28}
                    step="0.5"
                    value={gstPercent}
                    onChange={(e) => setGstPercent(e.target.value)}
                  />
                  <div className="space-y-1">
                    <Input
                      label="Takeaway Packaging Fee (₹)"
                      type="number"
                      min={0}
                      max={500}
                      step="1"
                      value={packagingCharge}
                      onChange={(e) => setPackagingCharge(e.target.value)}
                    />
                  </div>
                </div>
                <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                  <IndianRupee className="h-3 w-3 text-[#F96D2F]" />
                  UPI ID, payment modes, GST, and packaging fees apply exclusively to{" "}
                  <strong>{branch.name}</strong>.
                </p>
              </Card>

              <Card className="p-5 sm:p-6 space-y-3.5">
                <div>
                  <h2 className="text-base font-extrabold text-[#141728]">
                    Cafeteria Management (Kitchen &amp; Counter Login)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Set an email ID &amp; password for your canteen&apos;s Kitchen
                    Display staff (accesses Cafeteria Management portal for{" "}
                    <strong>{branch.name}</strong> only).
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="Kitchen Staff Name"
                    value={cafeteriaName}
                    onChange={(e) => setCafeteriaName(e.target.value)}
                    placeholder="e.g. Main Block Kitchen"
                  />
                  <Input
                    label="Cafeteria Email ID"
                    type="email"
                    value={cafeteriaEmail}
                    onChange={(e) => setCafeteriaEmail(e.target.value)}
                    placeholder="e.g. kitchen@campus.edu"
                  />
                </div>
                <Input
                  label={
                    branch.managers?.[0]?.email
                      ? "New Cafeteria Password (leave blank to keep existing)"
                      : "Cafeteria Password (min 6 chars)"
                  }
                  type="password"
                  minLength={6}
                  value={cafeteriaPassword}
                  onChange={(e) => setCafeteriaPassword(e.target.value)}
                  placeholder="Enter password to create or reset"
                />
              </Card>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}
          {message && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" size="lg" isLoading={saving}>
              <Save className="h-4 w-4" />
              <span>Save Canteen Settings</span>
            </Button>
          </div>
        </form>
      ) : (
        <AdminSystemSettings />
      )}
    </DashboardLayout>
  );
}
