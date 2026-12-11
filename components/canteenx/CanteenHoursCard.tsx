"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Clock, Power, Save } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { BranchDTO } from "@/types/menu";
import { computeBranchStatus, getCurrentIstInfo } from "@/lib/istTime";

interface CanteenHoursCardProps {
  onUpdated?: (branch: BranchDTO) => void;
}

export function CanteenHoursCard({ onUpdated }: CanteenHoursCardProps) {
  const [branch, setBranch] = useState<BranchDTO | null>(null);
  const [openTime, setOpenTime] = useState("08:00");
  const [closeTime, setCloseTime] = useState("21:00");
  const [manualIsOpen, setManualIsOpen] = useState(true);
  const [istClock, setIstClock] = useState(() => getCurrentIstInfo().formatted);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadMyBranch() {
    const res = await fetch("/api/branches");
    if (!res.ok) return;
    const data = await res.json();
    const myBranch: BranchDTO | undefined = data?.branches?.[0];
    if (myBranch) {
      setBranch(myBranch);
      setOpenTime(myBranch.openTime || "08:00");
      setCloseTime(myBranch.closeTime || "21:00");
      setManualIsOpen(myBranch.manualIsOpen ?? myBranch.isOpen);
    }
  }

  useEffect(() => {
    loadMyBranch();
    const timer = setInterval(() => {
      setIstClock(getCurrentIstInfo().formatted);
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  async function handleSave(e: React.FormEvent) {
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
          openTime,
          closeTime,
          isOpen: manualIsOpen,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to update canteen schedule.");
        return;
      }
      if (data.branch) {
        setBranch(data.branch);
        onUpdated?.(data.branch);
      }
      setMessage("Saved! Canteen automatically opens & closes in IST.");
      window.dispatchEvent(new Event("canteen-updated"));
    } catch {
      setError("Network error while saving IST schedule.");
    } finally {
      setSaving(false);
    }
  }

  if (!branch) return null;

  const livePreview = computeBranchStatus({
    isOpen: manualIsOpen,
    openTime,
    closeTime,
  });

  return (
    <Card className="mb-6 border-slate-200/90 bg-gradient-to-br from-white via-[#FFF9F5] to-white p-4 sm:p-5">
      <form
        onSubmit={handleSave}
        className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between"
      >
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFF1EA] px-2.5 py-1 text-xs font-extrabold text-[#F96D2F]">
              <Clock className="h-3.5 w-3.5" />
              IST Auto Schedule • {istClock}
            </span>
            <Badge
              variant={
                livePreview.isOpen
                  ? "success"
                  : livePreview.autoClosedByTime
                  ? "warning"
                  : "danger"
              }
            >
              {livePreview.isOpen
                ? "Open Now (IST)"
                : livePreview.autoClosedByTime
                ? "Auto-Closed (Outside IST Hours)"
                : "Manually Closed"}
            </Badge>
          </div>
          <h2 className="text-sm sm:text-base font-extrabold text-[#141728]">
            {branch.name} — Open &amp; Close Time (Indian Standard Time)
          </h2>
          <p className="text-xs text-slate-500">
            Your canteen opens at{" "}
            <strong className="text-[#141728]">{livePreview.openHours} IST</strong>{" "}
            and automatically closes once the IST closing time passes.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="canteen-open-time"
              className="mb-1 block text-[11px] font-bold text-slate-600"
            >
              Opening Time (IST)
            </label>
            <input
              id="canteen-open-time"
              type="time"
              required
              value={openTime}
              onChange={(e) => setOpenTime(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#141728] outline-none focus:border-[#F96D2F]"
            />
          </div>

          <div>
            <label
              htmlFor="canteen-close-time"
              className="mb-1 block text-[11px] font-bold text-slate-600"
            >
              Closing Time (IST)
            </label>
            <input
              id="canteen-close-time"
              type="time"
              required
              value={closeTime}
              onChange={(e) => setCloseTime(e.target.value)}
              className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#141728] outline-none focus:border-[#F96D2F]"
            />
          </div>

          <button
            type="button"
            onClick={() => setManualIsOpen((v) => !v)}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition cursor-pointer ${
              manualIsOpen
                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            <span>{manualIsOpen ? "Accepting Orders" : "Force Closed"}</span>
          </button>

          <Button type="submit" isLoading={saving} className="h-10">
            <Save className="h-3.5 w-3.5" />
            <span>Save IST Hours</span>
          </Button>
        </div>
      </form>

      {error && (
        <p className="mt-2.5 text-xs font-semibold text-rose-600">{error}</p>
      )}
      {message && (
        <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{message}</span>
        </p>
      )}
    </Card>
  );
}
