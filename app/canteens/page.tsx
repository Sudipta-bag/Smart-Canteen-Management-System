"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useEffect, useRef, useState } from "react";
import {
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Modal } from "@/components/ui/Modal";
import { BranchDTO } from "@/types/menu";
import { fetchAuthSession, invalidateClientCache } from "@/lib/clientCache";
import { prepareUploadImage } from "@/lib/clientImage";
import { SessionUser } from "@/types/user";

export default function CanteensManagementPage() {
  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add branch + manager credentials form
  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [openTime, setOpenTime] = useState("08:00");
  const [closeTime, setCloseTime] = useState("20:30");
  const [themeColor, setThemeColor] = useState("peach");
  const [iconKey, setIconKey] = useState("school");
  const [managerName, setManagerName] = useState("");
  const [managerEmail, setManagerEmail] = useState("");
  const [managerPassword, setManagerPassword] = useState("");

  // Set/Update login modal for existing canteen
  const [credBranch, setCredBranch] = useState<BranchDTO | null>(null);
  const [credManagerName, setCredManagerName] = useState("");
  const [credEmail, setCredEmail] = useState("");
  const [credPassword, setCredPassword] = useState("");
  const [credError, setCredError] = useState<string | null>(null);
  const [credSaving, setCredSaving] = useState(false);

  // Full Edit Canteen modal for Admin
  const [editBranch, setEditBranch] = useState<BranchDTO | null>(null);
  const [editName, setEditName] = useState("");
  const [editLocation, setEditLocation] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editContactPhone, setEditContactPhone] = useState("");
  const [editPrepTimeLabel, setEditPrepTimeLabel] = useState("10-15 mins");
  const [editOpenTime, setEditOpenTime] = useState("08:00");
  const [editCloseTime, setEditCloseTime] = useState("21:00");
  const [editIsOpen, setEditIsOpen] = useState(true);
  const [editThemeColor, setEditThemeColor] = useState("peach");
  const [editIconKey, setEditIconKey] = useState("school");
  const [editImage, setEditImage] = useState<string | null>(null);
  const [editAcceptDineIn, setEditAcceptDineIn] = useState(true);
  const [editAcceptTakeaway, setEditAcceptTakeaway] = useState(true);
  const [editAllowUpiPayment, setEditAllowUpiPayment] = useState(true);
  const [editAllowCashPayment, setEditAllowCashPayment] = useState(true);
  const [editMerchantUpiId, setEditMerchantUpiId] = useState("");
  const [editMerchantPayeeName, setEditMerchantPayeeName] = useState("");
  const [editGstPercent, setEditGstPercent] = useState("5");
  const [editPackagingCharge, setEditPackagingCharge] = useState("0");
  const [editUploadingPhoto, setEditUploadingPhoto] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const editFileInputRef = useRef<HTMLInputElement | null>(null);

  const [pageMessage, setPageMessage] = useState<string | null>(null);

  async function loadPage() {
    try {
      const [authData, branchesRes] = await Promise.all([
        fetchAuthSession(),
        fetch("/api/branches", { cache: "no-store" }),
      ]);
      if (authData?.authenticated && authData?.user) {
        setUser(authData.user);
      }
      const data = await branchesRes.json();
      setBranches(data.branches ?? []);
    } finally {
      setAuthLoaded(true);
    }
  }

  useEffect(() => {
    loadPage();
  }, []);

  const isAdmin =
    user?.role === "ADMIN" || user?.accountType === "ADMIN";

  async function handleAddBranch(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          location,
          openTime,
          closeTime,
          themeColor,
          iconKey,
          managerName,
          managerEmail,
          managerPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to add canteen branch.");
        return;
      }
      setModalOpen(false);
      setPageMessage(
        `Created ${name.trim()} with manager login (${managerEmail.trim().toLowerCase()}).`
      );
      setName("");
      setLocation("");
      setManagerName("");
      setManagerEmail("");
      setManagerPassword("");
      loadPage();
    } catch {
      setError("Network error while adding branch.");
    } finally {
      setLoading(false);
    }
  }

  function openCredentialsModal(branch: BranchDTO) {
    const existingManager = branch.managers?.[0];
    setCredBranch(branch);
    setCredManagerName(existingManager?.name || `${branch.name} Manager`);
    setCredEmail(existingManager?.email || "");
    setCredPassword("");
    setCredError(null);
  }

  function openEditModal(branch: BranchDTO) {
    setEditBranch(branch);
    setEditName(branch.name || "");
    setEditLocation(branch.location || "");
    setEditDescription(branch.description || "");
    setEditContactPhone(branch.contactPhone || "");
    setEditPrepTimeLabel(branch.prepTimeLabel || "10-15 mins");
    setEditOpenTime(branch.openTime || "08:00");
    setEditCloseTime(branch.closeTime || "21:00");
    setEditIsOpen(branch.manualIsOpen ?? branch.isOpen);
    setEditThemeColor(branch.themeColor || "peach");
    setEditIconKey(branch.iconKey || "school");
    setEditImage(branch.image || null);
    setEditAcceptDineIn(branch.acceptDineIn ?? true);
    setEditAcceptTakeaway(branch.acceptTakeaway ?? true);
    setEditAllowUpiPayment(branch.allowUpiPayment ?? true);
    setEditAllowCashPayment(branch.allowCashPayment ?? true);
    setEditMerchantUpiId(branch.merchantUpiId || "");
    setEditMerchantPayeeName(branch.merchantPayeeName || "");
    setEditGstPercent(String(branch.gstPercent ?? 5));
    setEditPackagingCharge(String(branch.packagingCharge ?? 0));
    setEditError(null);
  }

  async function handleEditPhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !editBranch) return;
    setEditError(null);
    setEditUploadingPhoto(true);
    try {
      const optimized = await prepareUploadImage(file);
      const formData = new FormData();
      formData.append("file", optimized);
      formData.append("branchId", editBranch.id);
      const uploadRes = await fetch("/api/branches/upload", {
        method: "POST",
        body: formData,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) {
        setEditError(uploadData.error || "Unable to upload canteen photo.");
        return;
      }
      setEditImage(uploadData.url);
    } catch {
      setEditError("Network error while uploading canteen photo.");
    } finally {
      setEditUploadingPhoto(false);
      e.target.value = "";
    }
  }

  async function handleSaveEditBranch(e: React.FormEvent) {
    e.preventDefault();
    if (!editBranch) return;
    setEditError(null);
    setEditSaving(true);
    try {
      const res = await fetch("/api/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: editBranch.id,
          name: editName,
          location: editLocation,
          description: editDescription,
          contactPhone: editContactPhone,
          prepTimeLabel: editPrepTimeLabel,
          openTime: editOpenTime,
          closeTime: editCloseTime,
          isOpen: editIsOpen,
          themeColor: editThemeColor,
          iconKey: editIconKey,
          image: editImage,
          acceptDineIn: editAcceptDineIn,
          acceptTakeaway: editAcceptTakeaway,
          allowUpiPayment: editAllowUpiPayment,
          allowCashPayment: editAllowCashPayment,
          merchantUpiId: editMerchantUpiId.trim() || null,
          merchantPayeeName: editMerchantPayeeName.trim() || null,
          gstPercent: Number(editGstPercent),
          packagingCharge: Number(editPackagingCharge),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEditError(data.error || "Unable to update canteen details.");
        return;
      }
      invalidateClientCache("/api/branches");
      invalidateClientCache("/api/menu");
      window.dispatchEvent(new Event("canteen-updated"));
      setEditBranch(null);
      setPageMessage(
        `Updated ${editName.trim()} (${editLocation.trim()}) successfully.`
      );
      loadPage();
    } catch {
      setEditError("Network error while updating canteen details.");
    } finally {
      setEditSaving(false);
    }
  }

  async function handleSaveCredentials(e: React.FormEvent) {
    e.preventDefault();
    if (!credBranch) return;
    setCredError(null);
    setCredSaving(true);
    try {
      const res = await fetch("/api/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: credBranch.id,
          managerName: credManagerName,
          managerEmail: credEmail,
          managerPassword: credPassword || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCredError(data.error || "Unable to update canteen credentials.");
        return;
      }
      const savedBranchName = credBranch.name;
      const savedEmail = credEmail.trim().toLowerCase();
      setCredBranch(null);
      setPageMessage(
        `Saved login credentials for ${savedBranchName} (${savedEmail}). Manager can now sign in under Canteen Management.`
      );
      loadPage();
    } catch {
      setCredError("Network error while saving credentials.");
    } finally {
      setCredSaving(false);
    }
  }

  async function handleToggleOpen(branch: BranchDTO) {
    const currentManual = branch.manualIsOpen ?? branch.isOpen;
    try {
      const res = await fetch("/api/branches", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: branch.id, isOpen: !currentManual }),
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to update canteen status."));
        return;
      }
      clearActionError();
      loadPage();
    } catch {
      reportActionError("Network error while updating canteen status.");
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await fetch(`/api/branches?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to remove canteen."));
        return;
      }
      clearActionError();
      loadPage();
    } catch {
      reportActionError("Network error while removing canteen.");
    }
  }

  return (
    <DashboardLayout
      title="Canteen Branches"
      subtitle="Add campus canteens and assign each canteen's manager email ID & password"
    >
      {authLoaded && !isAdmin ? (
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-[#141728]">
            Admin Access Only
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Only System Admins can add canteens and configure canteen login
            credentials.
          </p>
        </Card>
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-[#141728]">
                {branches.length} Campus Canteens Configured
              </p>
              <p className="text-xs text-slate-500">
                Create canteens and set each canteen&apos;s email ID &amp;
                password. Menus, tables, and inventory are managed exclusively
                by each canteen&apos;s manager.
              </p>
            </div>

            <Button
              onClick={() => {
                setError(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              <span>Add Canteen Branch</span>
            </Button>
          </div>

          {pageMessage && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>{pageMessage}</span>
              </span>
              <button
                type="button"
                onClick={() => setPageMessage(null)}
                className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {branches.map((b) => {
              const mgr = b.managers?.[0];
              return (
                <Card key={b.id} className="overflow-hidden">
                  {b.image && (
                    <div className="h-32 w-full overflow-hidden bg-slate-100">
                      <img
                        src={b.image}
                        alt={b.name}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <div className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF1EA] text-[#F96D2F]">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-extrabold text-[#141728]">
                          {b.name}
                        </h3>
                        <p className="flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3 w-3 text-[#F96D2F]" />
                          {b.location}
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={
                        b.isOpen
                          ? "success"
                          : b.autoClosedByTime
                          ? "warning"
                          : "danger"
                      }
                    >
                      {b.isOpen
                        ? "Open (IST)"
                        : b.autoClosedByTime
                        ? "Auto-Closed (IST)"
                        : "Closed"}
                    </Badge>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {b.openHours} IST
                    </span>
                    <span className="inline-flex items-center gap-1 font-bold text-[#141728]">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      {(b._count?.reviews ?? 0) > 0
                        ? `${b.rating.toFixed(1)} (${b._count?.reviews})`
                        : "No ratings yet"}
                    </span>
                  </div>

                  {(b.description || b.contactPhone) && (
                    <div className="mt-2 space-y-1 text-xs text-slate-500">
                      {b.description && (
                        <p className="line-clamp-1">{b.description}</p>
                      )}
                      {b.contactPhone && (
                        <p className="inline-flex items-center gap-1 font-medium text-slate-600">
                          <Phone className="h-3 w-3 text-slate-400" />
                          <span>{b.contactPhone}</span>
                        </p>
                      )}
                    </div>
                  )}

                  <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 font-bold text-[#141728] min-w-0">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-[#F96D2F]" />
                        <span className="truncate">
                          {mgr?.email ? mgr.email : "No manager email set"}
                        </span>
                      </p>
                      {mgr?.email && (
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">
                          Login Active
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {mgr?.name ? `Manager: ${mgr.name}` : "Set email ID & password to enable manager login"}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openEditModal(b)}
                      >
                        <Pencil className="h-3.5 w-3.5 text-[#F96D2F]" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleOpen(b)}
                      >
                        {(b.manualIsOpen ?? b.isOpen) ? "Set Closed" : "Set Open"}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openCredentialsModal(b)}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        <span>{mgr?.email ? "Reset Login" : "Set Login"}</span>
                      </Button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(b.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      title="Delete branch"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  </div>
                </Card>
              );
            })}
          </div>

          <Modal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            title="Add New Canteen Branch & Credentials"
          >
            <form onSubmit={handleAddBranch} className="space-y-4">
              <Input
                label="Canteen Name *"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Science Block Café"
              />
              <Input
                label="Campus Location *"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Science Building, 2nd Floor"
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Opening Time (IST)"
                  type="time"
                  required
                  value={openTime}
                  onChange={(e) => setOpenTime(e.target.value)}
                />
                <Input
                  label="Closing Time (IST)"
                  type="time"
                  required
                  value={closeTime}
                  onChange={(e) => setCloseTime(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Select
                  label="Card Theme"
                  value={themeColor}
                  onChange={(e) => setThemeColor(e.target.value)}
                >
                  <option value="peach">Warm Peach</option>
                  <option value="sky">Sky Blue</option>
                  <option value="mint">Fresh Mint</option>
                  <option value="lavender">Soft Lavender</option>
                </Select>
                <Select
                  label="Branch Icon"
                  value={iconKey}
                  onChange={(e) => setIconKey(e.target.value)}
                >
                  <option value="school">Cafeteria Building</option>
                  <option value="tech">Academic Block</option>
                  <option value="library">Hostel / Cafe</option>
                  <option value="hostel">Hostel Canteen</option>
                </Select>
              </div>

              <div className="space-y-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/50 p-3.5">
                <p className="text-xs font-extrabold text-emerald-900">
                  Canteen Manager Login Credentials
                </p>
                <Input
                  label="Manager Name"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  placeholder="e.g. Science Café Manager"
                />
                <Input
                  label="Canteen Email ID *"
                  type="email"
                  required
                  value={managerEmail}
                  onChange={(e) => setManagerEmail(e.target.value)}
                  placeholder="e.g. sciencecafe@campus.edu"
                />
                <Input
                  label="Canteen Password *"
                  type="password"
                  required
                  minLength={6}
                  value={managerPassword}
                  onChange={(e) => setManagerPassword(e.target.value)}
                  placeholder="Min 6 characters"
                />
              </div>

              {error && (
                <p className="text-xs font-semibold text-rose-600">{error}</p>
              )}
              <Button type="submit" isLoading={loading} className="w-full">
                Create Canteen &amp; Set Credentials
              </Button>
            </form>
          </Modal>

          <Modal
            open={Boolean(credBranch)}
            onClose={() => setCredBranch(null)}
            title={
              credBranch
                ? `Canteen Login: ${credBranch.name}`
                : "Set Canteen Login"
            }
          >
            <form onSubmit={handleSaveCredentials} className="space-y-4">
              <Input
                label="Manager Name"
                value={credManagerName}
                onChange={(e) => setCredManagerName(e.target.value)}
                placeholder="Canteen Manager Name"
              />
              <Input
                label="Canteen Email ID *"
                type="email"
                required
                value={credEmail}
                onChange={(e) => setCredEmail(e.target.value)}
                placeholder="manager@campus.edu"
              />
              <Input
                label={
                  credBranch?.managers?.[0]?.email
                    ? "New Password (leave blank to keep existing)"
                    : "Canteen Password *"
                }
                type="password"
                required={!credBranch?.managers?.[0]?.email}
                minLength={6}
                value={credPassword}
                onChange={(e) => setCredPassword(e.target.value)}
                placeholder="Min 6 characters"
              />
              {credError && (
                <p className="text-xs font-semibold text-rose-600">
                  {credError}
                </p>
              )}
              <Button type="submit" isLoading={credSaving} className="w-full">
                Save Canteen Credentials
              </Button>
            </form>
          </Modal>

          <Modal
            open={Boolean(editBranch)}
            onClose={() => setEditBranch(null)}
            title={
              editBranch ? `Edit Canteen: ${editBranch.name}` : "Edit Canteen"
            }
            className="max-w-2xl"
          >
            <form onSubmit={handleSaveEditBranch} className="space-y-4">
              {/* Canteen Photo Preview & Upload */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                <div className="relative flex h-36 items-center justify-center bg-gradient-to-br from-[#FFF1E8] to-[#FFE1CF]">
                  {editImage ? (
                    <img
                      src={editImage}
                      alt={editName || "Canteen"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Building2 className="h-10 w-10 text-[#F96D2F]" />
                  )}
                  <input
                    ref={editFileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleEditPhotoPick}
                    className="hidden"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <span className="text-[11px] font-semibold text-slate-500">
                    Storefront Banner Photo
                  </span>
                  <div className="flex items-center gap-2">
                    {editImage && (
                      <button
                        type="button"
                        onClick={() => setEditImage(null)}
                        className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                      >
                        Remove Photo
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={editUploadingPhoto}
                      onClick={() => editFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#141728] px-3 py-1 text-[11px] font-bold text-white hover:bg-[#222742] cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5 text-[#F96D2F]" />
                      <span>
                        {editUploadingPhoto ? "Uploading..." : "Upload Photo"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Canteen Name *"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="e.g. Boy's Hostel"
                />
                <Input
                  label="Campus Location *"
                  required
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  placeholder="e.g. Boy's Hostel Block, Ground Floor"
                />
              </div>

              <Input
                label="Description / Tagline"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder="e.g. Homestyle meals, parathas & late-evening chai"
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Counter Contact Phone"
                  value={editContactPhone}
                  onChange={(e) => setEditContactPhone(e.target.value)}
                  placeholder="e.g. +91 9876543210"
                />
                <Input
                  label="Estimated Prep Time Label"
                  value={editPrepTimeLabel}
                  onChange={(e) => setEditPrepTimeLabel(e.target.value)}
                  placeholder="e.g. 10-15 mins"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Input
                  label="Opening Time (IST)"
                  type="time"
                  required
                  value={editOpenTime}
                  onChange={(e) => setEditOpenTime(e.target.value)}
                />
                <Input
                  label="Closing Time (IST)"
                  type="time"
                  required
                  value={editCloseTime}
                  onChange={(e) => setEditCloseTime(e.target.value)}
                />
                <Select
                  label="Operational Status"
                  value={editIsOpen ? "open" : "closed"}
                  onChange={(e) => setEditIsOpen(e.target.value === "open")}
                >
                  <option value="open">Open (IST Schedule)</option>
                  <option value="closed">Manually Closed</option>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Select
                  label="Card Theme"
                  value={editThemeColor}
                  onChange={(e) => setEditThemeColor(e.target.value)}
                >
                  <option value="peach">Warm Peach</option>
                  <option value="sky">Sky Blue</option>
                  <option value="mint">Fresh Mint</option>
                  <option value="lavender">Soft Lavender</option>
                  <option value="slate">Cool Slate</option>
                </Select>
                <Select
                  label="Branch Icon"
                  value={editIconKey}
                  onChange={(e) => setEditIconKey(e.target.value)}
                >
                  <option value="school">Cafeteria Building</option>
                  <option value="tech">Academic Block</option>
                  <option value="library">Hostel / Cafe</option>
                  <option value="hostel">Hostel Canteen</option>
                  <option value="sports">Campus Stall</option>
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-[#141728]">
                    Ordering Modes
                  </p>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editAcceptTakeaway}
                      onChange={(e) => setEditAcceptTakeaway(e.target.checked)}
                      className="h-4 w-4 accent-[#F96D2F]"
                    />
                    <span>Accept Counter Pickup (Takeaway)</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editAcceptDineIn}
                      onChange={(e) => setEditAcceptDineIn(e.target.checked)}
                      className="h-4 w-4 accent-[#F96D2F]"
                    />
                    <span>Accept Dine-In (Table Ordering)</span>
                  </label>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-extrabold text-[#141728]">
                    Accepted Payments
                  </p>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editAllowUpiPayment}
                      onChange={(e) => setEditAllowUpiPayment(e.target.checked)}
                      className="h-4 w-4 accent-[#F96D2F]"
                    />
                    <span>Allow UPI Online Payment</span>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editAllowCashPayment}
                      onChange={(e) => setEditAllowCashPayment(e.target.checked)}
                      className="h-4 w-4 accent-[#F96D2F]"
                    />
                    <span>Allow Cash at Counter</span>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Input
                  label="GST (%)"
                  type="number"
                  min={0}
                  max={28}
                  step="0.5"
                  value={editGstPercent}
                  onChange={(e) => setEditGstPercent(e.target.value)}
                />
                <Input
                  label="Packaging Fee (₹)"
                  type="number"
                  min={0}
                  max={500}
                  value={editPackagingCharge}
                  onChange={(e) => setEditPackagingCharge(e.target.value)}
                />
                <Input
                  label="Canteen UPI ID"
                  value={editMerchantUpiId}
                  onChange={(e) => setEditMerchantUpiId(e.target.value)}
                  placeholder="name@bank"
                />
                <Input
                  label="Merchant Payee"
                  value={editMerchantPayeeName}
                  onChange={(e) => setEditMerchantPayeeName(e.target.value)}
                  placeholder="Payee Name"
                />
              </div>

              {editError && (
                <p className="text-xs font-semibold text-rose-600">
                  {editError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditBranch(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" isLoading={editSaving}>
                  Save Canteen Changes
                </Button>
              </div>
            </form>
          </Modal>
        </>
      )}
    </DashboardLayout>
  );
}
