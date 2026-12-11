"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useEffect, useState } from "react";
import { Lock, Plus, Store } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { TableGrid } from "@/components/tables/TableGrid";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { TableDTO, TableStatus } from "@/types/table";
import { SessionUser } from "@/types/user";

export default function TablesPage() {
  const [tables, setTables] = useState<TableDTO[]>([]);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tableNumber, setTableNumber] = useState("");
  const [label, setLabel] = useState("");
  const [capacity, setCapacity] = useState("4");
  const [location, setLocation] = useState("Main Hall");

  async function loadTables() {
    try {
      const authRes = await fetch("/api/auth/login", { cache: "no-store" });
      const authData = await authRes.json();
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
      setAuthLoaded(true);
    }
  }

  useEffect(() => {
    loadTables();
    const interval = setInterval(loadTables, 6000);
    return () => clearInterval(interval);
  }, []);

  const isManager =
    user?.role === "CANTEEN_MANAGER" ||
    user?.accountType === "CANTEEN_MANAGER";
  const isStaff =
    isManager ||
    user?.role === "CAFETERIA_STAFF" ||
    user?.accountType === "CAFETERIA_STAFF";

  async function handleAddTable(e: React.FormEvent) {
    e.preventDefault();
    if (!isManager) return;
    setError(null);
    setSaving(true);
    try {
      const res = await fetch("/api/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableNumber: Number(tableNumber),
          label: label.trim() || `Table ${tableNumber}`,
          capacity: Number(capacity || 4),
          location: location.trim() || "Main Hall",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to add table.");
        return;
      }
      setModalOpen(false);
      setTableNumber("");
      setLabel("");
      setCapacity("4");
      setLocation("Main Hall");
      loadTables();
    } catch {
      setError("Network error while adding table.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(id: string, status: TableStatus) {
    if (!isStaff) return;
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
      clearActionError();
      loadTables();
    } catch {
      reportActionError("Network error while updating table status.");
    }
  }

  async function handleDelete(id: string) {
    if (!isManager) return;
    try {
      const res = await fetch(`/api/tables?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to delete table."));
        return;
      }
      clearActionError();
      loadTables();
    } catch {
      reportActionError("Network error while deleting table.");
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
                {tables.length} tables)
              </span>
            </div>

            {isManager && (
              <Button
                onClick={() => {
                  setError(null);
                  setModalOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                <span>Add Table</span>
              </Button>
            )}
          </div>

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
          ) : (
            <TableGrid
              tables={tables}
              onStatusChange={handleStatusChange}
              onDelete={isManager ? handleDelete : undefined}
            />
          )}

          <Modal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            title="Add New Dine-In Table"
          >
            <form onSubmit={handleAddTable} className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                Adding table to: {user?.branchName || "Your Canteen"}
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
                Save Table
              </Button>
            </form>
          </Modal>
        </>
      )}
    </DashboardLayout>
  );
}
