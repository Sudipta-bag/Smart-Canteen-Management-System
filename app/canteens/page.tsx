"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  Mail,
  MapPin,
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
  const [pageMessage, setPageMessage] = useState<string | null>(null);

  async function loadPage() {
    try {
      const [authRes, branchesRes] = await Promise.all([
        fetch("/api/auth/login", { cache: "no-store" }),
        fetch("/api/branches", { cache: "no-store" }),
      ]);
      const authData = await authRes.json();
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

                  <div className="mt-4 flex items-center justify-between text-xs text-slate-500">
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
                    <div className="flex items-center gap-2">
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
                  <option value="tech">Engineering / Tech</option>
                  <option value="library">Library Café</option>
                  <option value="hostel">Hostel Mess</option>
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
        </>
      )}
    </DashboardLayout>
  );
}
