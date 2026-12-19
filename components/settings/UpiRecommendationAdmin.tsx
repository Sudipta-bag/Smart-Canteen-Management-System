"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Activity, Plus, Sparkles, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { UPI_APPS_CATALOG, UpiAppId } from "@/lib/upiCatalog";
import { UpiBrandLogo } from "@/components/canteenx/UpiBrandLogos";

interface CampaignRow {
  id: string;
  upiApp: string;
  title: string;
  subtitle: string | null;
  badgeText: string | null;
  cashbackAmount: number;
  minOrderAmount: number;
  priorityBoost: number;
  activeMonth: string | null;
  isActive: boolean;
}

interface TelemetryRow {
  upiApp: UpiAppId;
  name: string;
  successCount: number;
  failedCount: number;
  totalAttempts?: number;
  sharePercent: number;
  smoothedSuccessRate: number | null;
  volume: number;
}

interface UpiRecommendationAdminProps {
  branchId?: string;
  branchName?: string;
}

export function UpiRecommendationAdmin({
  branchId,
  branchName,
}: UpiRecommendationAdminProps = {}) {
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryRow[]>([]);
  const [currentMonth, setCurrentMonth] = useState("2026-12");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create campaign form
  const [upiApp, setUpiApp] = useState<UpiAppId>("GPay");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [cashbackAmount, setCashbackAmount] = useState("15");
  const [minOrderAmount, setMinOrderAmount] = useState("60");
  const [priorityBoost, setPriorityBoost] = useState("25");
  const [activeMonth, setActiveMonth] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/payments/campaigns", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setCampaigns(data.campaigns || []);
      setTelemetry(data.telemetry || []);
      if (data.targetMonth) {
        setCurrentMonth(data.targetMonth);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/payments/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(branchId ? { branchId } : {}),
          upiApp,
          title,
          subtitle: subtitle || undefined,
          cashbackAmount: Number(cashbackAmount) || 0,
          minOrderAmount: Number(minOrderAmount) || 0,
          priorityBoost: Number(priorityBoost) || 0,
          activeMonth: activeMonth.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to add UPI offer.");
        return;
      }
      setTitle("");
      setSubtitle("");
      await loadData();
    } catch {
      setError("Network error while saving UPI offer.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleCampaign(id: string, isActive: boolean) {
    const res = await fetch("/api/payments/campaigns", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isActive }),
    });
    if (res.ok) {
      await loadData();
    }
  }

  async function handleDeleteCampaign(id: string) {
    const res = await fetch(
      `/api/payments/campaigns?id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      await loadData();
    }
  }

  if (loading) {
    return <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />;
  }

  const totalPaid = telemetry.reduce((s, r) => s + r.successCount, 0);
  const totalVolume = telemetry.reduce((s, r) => s + r.volume, 0);

  return (
    <Card className="p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-[#F96D2F]">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#141728]">
              {branchName
                ? `UPI Offers & Payment Analytics • ${branchName}`
                : "UPI Offers & Payment Analytics"}
            </h2>
            <p className="text-xs text-slate-500">
              {branchName
                ? `Manage monthly UPI cashback offers and track payment performance for ${branchName}`
                : "Configure campus-wide UPI cashback offers and monitor 30-day payment reliability"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="info">Current Month: {currentMonth}</Badge>
          <Badge variant="success">
            {totalPaid} Paid • ₹{totalVolume.toLocaleString("en-IN")}
          </Badge>
        </div>
      </div>

      {/* 30-Day UPI Payment Performance + Configured Offers */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#141728]">
              <Activity className="h-3.5 w-3.5 text-emerald-600" />
              <span>30-Day UPI App Performance</span>
            </div>
            <span className="text-[11px] font-semibold text-slate-400">
              Auto-ranked at checkout
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[10px] font-bold uppercase text-slate-400">
                <tr>
                  <th className="py-2">UPI App</th>
                  <th className="py-2">Paid</th>
                  <th className="py-2">Share</th>
                  <th className="py-2">Health</th>
                  <th className="py-2 text-right">Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {telemetry.map((row) => (
                  <tr key={row.upiApp}>
                    <td className="py-2 font-bold text-[#141728]">
                      <div className="flex items-center gap-2">
                        <UpiBrandLogo app={row.upiApp} size="sm" />
                        <span>{row.upiApp}</span>
                      </div>
                    </td>
                    <td className="py-2 font-semibold text-slate-700">
                      {row.successCount}
                    </td>
                    <td className="py-2 text-slate-500 font-semibold">
                      {row.sharePercent}%
                    </td>
                    <td className="py-2">
                      {row.smoothedSuccessRate === null ? (
                        <Badge variant="default">No orders yet</Badge>
                      ) : (
                        <Badge
                          variant={
                            row.smoothedSuccessRate >= 90 ? "success" : "warning"
                          }
                        >
                          {row.smoothedSuccessRate >= 90 ? "Healthy" : "Degraded"} (
                          {row.smoothedSuccessRate}%)
                        </Badge>
                      )}
                    </td>
                    <td className="py-2 text-right font-semibold text-[#141728]">
                      ₹{row.volume.toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-extrabold text-[#141728]">
              Active &amp; Scheduled UPI Offers ({campaigns.length})
            </p>
            <span className="text-[11px] text-slate-400">
              Boosts checkout placement
            </span>
          </div>

          {campaigns.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
              No custom UPI offers configured yet. Add an offer below to promote
              a UPI app at checkout.
            </div>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {campaigns.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                    c.isActive
                      ? "border-slate-200 bg-white"
                      : "border-slate-100 bg-slate-50 opacity-65"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UpiBrandLogo app={c.upiApp as UpiAppId} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-xs font-extrabold text-[#141728] truncate">
                          {c.upiApp} • {c.title}
                        </p>
                        <Badge variant={c.activeMonth ? "info" : "default"}>
                          {c.activeMonth || "Always Active"}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        ₹{c.cashbackAmount} reward on ₹{c.minOrderAmount}+
                        {c.subtitle ? ` • ${c.subtitle}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleCampaign(c.id, !c.isActive)}
                      className={`rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                        c.isActive
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {c.isActive ? "Active" : "Paused"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCampaign(c.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      aria-label="Delete offer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add New UPI Offer */}
      <form
        onSubmit={handleCreateCampaign}
        className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
      >
        <p className="text-xs font-extrabold text-[#141728]">
          Add UPI Cashback / Partner Offer
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Select
            label="UPI App"
            value={upiApp}
            onChange={(e) => setUpiApp(e.target.value as UpiAppId)}
          >
            {UPI_APPS_CATALOG.map((a) => (
              <option key={a.id} value={a.id}>
                {a.id}
              </option>
            ))}
          </Select>
          <Input
            label="Active Month (optional)"
            type="month"
            value={activeMonth}
            onChange={(e) => setActiveMonth(e.target.value)}
          />
          <Input
            label="Offer Title *"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Flat ₹15 Cashback"
            required
          />
          <Input
            label="Reward Value (₹)"
            type="number"
            min={0}
            value={cashbackAmount}
            onChange={(e) => setCashbackAmount(e.target.value)}
          />
          <Input
            label="Min Order (₹)"
            type="number"
            min={0}
            value={minOrderAmount}
            onChange={(e) => setMinOrderAmount(e.target.value)}
          />
          <Select
            label="Placement Priority"
            value={priorityBoost}
            onChange={(e) => setPriorityBoost(e.target.value)}
          >
            <option value="10">Standard</option>
            <option value="25">Featured</option>
            <option value="45">Top Recommended</option>
          </Select>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1">
            <Input
              label="Offer Description (shown on checkout)"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Instant cashback on orders ₹60+"
            />
          </div>
          <Button type="submit" size="md" isLoading={saving}>
            <Plus className="h-4 w-4" />
            <span>Add UPI Offer</span>
          </Button>
        </div>
        {error && (
          <p className="text-xs font-semibold text-rose-600">{error}</p>
        )}
      </form>
    </Card>
  );
}
