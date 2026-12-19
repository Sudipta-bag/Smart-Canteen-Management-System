"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Armchair,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Store,
  Utensils,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { TableGrid } from "@/components/tables/TableGrid";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { TableDTO, TableStatus } from "@/types/table";
import { fetchAuthSession } from "@/lib/clientCache";
import { SessionUser } from "@/types/user";

export default function TablesPage() {
  const [tables, setTables] = useState<TableDTO[]>([]);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyTableId, setBusyTableId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<TableStatus | "ALL">("ALL");
  const [zoneFilter, setZoneFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTable, setEditingTable] = useState<TableDTO | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tableNumber, setTableNumber] = useState("");
  const [label, setLabel] = useState("");
  const [capacity, setCapacity] = useState("4");
  const [location, setLocation] = useState("Main Hall");
  const pollInflightRef = useRef(false);

  const loadTables = useCallback(async (showSpinner = false) => {
    if (!showSpinner && pollInflightRef.current) return;
    pollInflightRef.current = true;
    if (showSpinner) setRefreshing(true);
    try {
      const authData = await fetchAuthSession();
      const loggedUser: SessionUser | null =
        authData?.authenticated && authData?.user ? authData.user : null;
      setUser(loggedUser);

      if (
        loggedUser &&
        (loggedUser.role === "CANTEEN_MANAGER" ||
          loggedUser.role === "CAFETERIA_STAFF" ||
          loggedUser.accountType === "CANTEEN_MANAGER" ||
          loggedUser.accountType === "CAFETERIA_STAFF")
      ) {
        const res = await fetch("/api/tables", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setTables(data.tables ?? []);
        }
      }
    } finally {
      pollInflightRef.current = false;
      setAuthLoaded(true);
      if (showSpinner) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTables();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") loadTables();
    }, 10_000);
    return () => clearInterval(interval);
  }, [loadTables]);

  const isManager =
    user?.role === "CANTEEN_MANAGER" ||
    user?.accountType === "CANTEEN_MANAGER";
  const isStaff =
    isManager ||
    user?.role === "CAFETERIA_STAFF" ||
    user?.accountType === "CAFETERIA_STAFF";

  const stats = useMemo(() => {
    let available = 0;
    let occupied = 0;
    let reserved = 0;
    let cleaning = 0;
    let totalSeats = 0;
    for (const t of tables) {
      totalSeats += t.capacity;
      if (t.status === "AVAILABLE") available += 1;
      else if (t.status === "OCCUPIED") occupied += 1;
      else if (t.status === "RESERVED") reserved += 1;
      else if (t.status === "CLEANING") cleaning += 1;
    }
    return {
      total: tables.length,
      totalSeats,
      available,
      occupied,
      reserved,
      cleaning,
    };
  }, [tables]);

  const zones = useMemo(() => {
    const unique = new Set<string>();
    for (const t of tables) {
      const z = (t.location || "Main Hall").trim();
      if (z) unique.add(z);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [tables]);

  const filteredTables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tables.filter((t) => {
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      const loc = (t.location || "Main Hall").trim();
      if (zoneFilter !== "ALL" && loc !== zoneFilter) return false;
      if (!q) return true;
      return (
        String(t.tableNumber).includes(q) ||
        (t.label || "").toLowerCase().includes(q) ||
        loc.toLowerCase().includes(q) ||
        (t.activeOrder?.orderNumber || "").toLowerCase().includes(q) ||
        (t.activeOrder?.customerName || "").toLowerCase().includes(q)
      );
    });
  }, [tables, searchQuery, statusFilter, zoneFilter]);

  function openAddModal() {
    const maxNum = tables.reduce(
      (max, t) => Math.max(max, t.tableNumber),
      0
    );
    const nextNum = String(maxNum + 1);
    setEditingTable(null);
    setError(null);
    setTableNumber(nextNum);
    setLabel(`Table ${nextNum}`);
    setCapacity("4");
    setLocation("Main Hall");
    setModalOpen(true);
  }

  function openEditModal(table: TableDTO) {
    if (!isManager) return;
    setEditingTable(table);
    setError(null);
    setTableNumber(String(table.tableNumber));
    setLabel(table.label || `Table ${table.tableNumber}`);
    setCapacity(String(table.capacity));
    setLocation(table.location || "Main Hall");
    setModalOpen(true);
  }

  async function handleSaveTable(e: React.FormEvent) {
    e.preventDefault();
    if (!isManager) return;
    setError(null);
    setSaving(true);
    try {
      const payload = {
        ...(editingTable ? { id: editingTable.id } : {}),
        tableNumber: Number(tableNumber),
        label: label.trim() || `Table ${tableNumber}`,
        capacity: Number(capacity || 4),
        location: location.trim() || "Main Hall",
      };

      const res = await fetch("/api/tables", {
        method: editingTable ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(
          data.error ||
            (editingTable ? "Unable to update table." : "Unable to add table.")
        );
        return;
      }
      setModalOpen(false);
      setEditingTable(null);
      clearActionError();
      loadTables();
    } catch {
      setError("Network error while saving table.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(id: string, status: TableStatus) {
    if (!isStaff) return;
    setBusyTableId(id);
    try {
      const res = await fetch("/api/tables", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to update table status."));
        return;
      }
      const data = await res.json();
      if (data?.table) {
        setTables((prev) =>
          prev.map((t) => (t.id === id ? data.table : t))
        );
      } else {
        loadTables();
      }
      clearActionError();
    } catch {
      reportActionError("Network error while updating table status.");
    } finally {
      setBusyTableId(null);
    }
  }

  async function handleDelete(id: string) {
    if (!isManager) return;
    setBusyTableId(id);
    try {
      const res = await fetch(`/api/tables?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to delete table."));
        return;
      }
      clearActionError();
      setTables((prev) => prev.filter((t) => t.id !== id));
    } catch {
      reportActionError("Network error while deleting table.");
    } finally {
      setBusyTableId(null);
    }
  }

  return (
    <DashboardLayout
      title="Tables"
      subtitle={
        isStaff && user?.branchName
          ? `Manage dine-in table occupancy exclusively for ${user.branchName}`
          : "Canteen dine-in table management"
      }
    >
      {authLoaded && !isStaff ? (
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-[#141728]">
            Canteen &amp; Cafeteria Staff Only
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Admins do not have permission to add or manage tables. Only each
            canteen&apos;s Manager or Cafeteria staff can manage tables for their own canteen.
          </p>
        </Card>
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900">
              <Store className="h-4 w-4 text-emerald-600" />
              <span>
                Your Canteen: {user?.branchName || "Assigned Canteen"} (
                {stats.total} {stats.total === 1 ? "table" : "tables"} •{" "}
                {stats.totalSeats} seats)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadTables(true)}
                disabled={refreshing}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
                <span>Live Sync</span>
              </Button>
              {isManager && (
                <Button onClick={openAddModal}>
                  <Plus className="h-4 w-4" />
                  <span>Add Table</span>
                </Button>
              )}
            </div>
          </div>

          <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Card className="p-3.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-500">
                <span>Total Tables</span>
                <Armchair className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <p className="mt-1 text-xl font-extrabold text-[#141728]">
                {stats.total}
              </p>
              <p className="text-[11px] text-slate-500">{stats.totalSeats} total seats</p>
            </Card>
            <Card
              className={`cursor-pointer p-3.5 transition hover:shadow-sm ${
                statusFilter === "AVAILABLE" ? "ring-2 ring-emerald-500" : ""
              }`}
              onClick={() =>
                setStatusFilter((prev) =>
                  prev === "AVAILABLE" ? "ALL" : "AVAILABLE"
                )
              }
            >
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                <span>Available</span>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              </div>
              <p className="mt-1 text-xl font-extrabold text-emerald-700">
                {stats.available}
              </p>
              <p className="text-[11px] text-slate-500">Ready to seat</p>
            </Card>
            <Card
              className={`cursor-pointer p-3.5 transition hover:shadow-sm ${
                statusFilter === "OCCUPIED" ? "ring-2 ring-[#F96D2F]" : ""
              }`}
              onClick={() =>
                setStatusFilter((prev) =>
                  prev === "OCCUPIED" ? "ALL" : "OCCUPIED"
                )
              }
            >
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-[#F96D2F]">
                <span>Occupied</span>
                <Utensils className="h-3.5 w-3.5 text-[#F96D2F]" />
              </div>
              <p className="mt-1 text-xl font-extrabold text-[#F96D2F]">
                {stats.occupied}
              </p>
              <p className="text-[11px] text-slate-500">Currently dining</p>
            </Card>
            <Card
              className={`cursor-pointer p-3.5 transition hover:shadow-sm ${
                statusFilter === "RESERVED" ? "ring-2 ring-sky-500" : ""
              }`}
              onClick={() =>
                setStatusFilter((prev) =>
                  prev === "RESERVED" ? "ALL" : "RESERVED"
                )
              }
            >
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-sky-700">
                <span>Reserved</span>
                <Clock className="h-3.5 w-3.5 text-sky-600" />
              </div>
              <p className="mt-1 text-xl font-extrabold text-sky-700">
                {stats.reserved}
              </p>
              <p className="text-[11px] text-slate-500">Held for guests</p>
            </Card>
            <Card
              className={`cursor-pointer p-3.5 transition hover:shadow-sm col-span-2 sm:col-span-1 ${
                statusFilter === "CLEANING" ? "ring-2 ring-amber-500" : ""
              }`}
              onClick={() =>
                setStatusFilter((prev) =>
                  prev === "CLEANING" ? "ALL" : "CLEANING"
                )
              }
            >
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-amber-700">
                <span>Cleaning</span>
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              </div>
              <p className="mt-1 text-xl font-extrabold text-amber-700">
                {stats.cleaning}
              </p>
              <p className="text-[11px] text-slate-500">Being cleared</p>
            </Card>
          </div>

          {tables.length > 0 && (
            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by table #, label, zone, order #, or customer..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-xs font-medium text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#F96D2F]"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="w-[155px]">
                  <Select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as TableStatus | "ALL")
                    }
                    className="h-10 text-xs"
                  >
                    <option value="ALL">All Statuses ({stats.total})</option>
                    <option value="AVAILABLE">Available ({stats.available})</option>
                    <option value="OCCUPIED">Occupied ({stats.occupied})</option>
                    <option value="RESERVED">Reserved ({stats.reserved})</option>
                    <option value="CLEANING">Cleaning ({stats.cleaning})</option>
                  </Select>
                </div>

                {zones.length > 1 && (
                  <div className="w-[160px]">
                    <Select
                      value={zoneFilter}
                      onChange={(e) => setZoneFilter(e.target.value)}
                      className="h-10 text-xs"
                    >
                      <option value="ALL">All Zones</option>
                      {zones.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </Select>
                  </div>
                )}
              </div>
            </div>
          )}

          {tables.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              No tables added for {user?.branchName || "your canteen"} yet.
              {isManager && (
                <>
                  {" "}
                  Click <strong>Add Table</strong> to create your first dine-in
                  table.
                </>
              )}
            </Card>
          ) : filteredTables.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              No tables match the current filter.{" "}
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("ALL");
                  setZoneFilter("ALL");
                }}
                className="cursor-pointer font-bold text-[#F96D2F] hover:underline"
              >
                Reset filters
              </button>
            </Card>
          ) : (
            <TableGrid
              tables={filteredTables}
              busyTableId={busyTableId}
              onStatusChange={handleStatusChange}
              onEdit={isManager ? openEditModal : undefined}
              onDelete={isManager ? handleDelete : undefined}
            />
          )}

          <Modal
            open={modalOpen}
            onClose={() => {
              setModalOpen(false);
              setEditingTable(null);
            }}
            title={
              editingTable
                ? `Edit Table #${editingTable.tableNumber}`
                : "Add New Dine-In Table"
            }
          >
            <form onSubmit={handleSaveTable} className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                {editingTable ? "Updating table in" : "Adding table to"}:{" "}
                {user?.branchName || "Your Canteen"}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Table Number *"
                  type="number"
                  required
                  min={1}
                  value={tableNumber}
                  onChange={(e) => setTableNumber(e.target.value)}
                  placeholder="e.g. 1"
                />
                <Input
                  label="Seat Capacity *"
                  type="number"
                  required
                  min={1}
                  max={50}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  placeholder="4"
                />
              </div>
              <Input
                label="Table Label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Window Table 1"
              />
              <Input
                label="Location / Zone"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Main Hall, Courtyard"
              />
              {error && (
                <p className="text-xs font-semibold text-rose-600">{error}</p>
              )}
              <Button type="submit" isLoading={saving} className="w-full">
                {editingTable ? "Update Table" : "Save Table"}
              </Button>
            </form>
          </Modal>
        </>
      )}
    </DashboardLayout>
  );
}
