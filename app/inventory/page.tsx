"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useEffect, useMemo, useState } from "react";
import { Lock, Minus, Pencil, Plus, Store, Trash2 } from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { InventoryDTO, InventoryStatus } from "@/types/inventory";
import { SessionUser } from "@/types/user";

export default function InventoryPage() {
  const [items, setItems] = useState<InventoryDTO[]>([]);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"ALL" | InventoryStatus>("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryDTO | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [itemName, setItemName] = useState("");
  const [category, setCategory] = useState("Grains");
  const [quantity, setQuantity] = useState("10");
  const [unit, setUnit] = useState("kg");
  const [minThreshold, setMinThreshold] = useState("5");
  const [costPerUnit, setCostPerUnit] = useState("0");
  const [supplier, setSupplier] = useState("");

  async function loadInventory() {
    try {
      const authRes = await fetch("/api/auth/login", { cache: "no-store" });
      const authData = await authRes.json();
      const loggedUser: SessionUser | null =
        authData?.authenticated && authData?.user ? authData.user : null;
      setUser(loggedUser);

      if (
        loggedUser &&
        (loggedUser.role === "CANTEEN_MANAGER" ||
          loggedUser.accountType === "CANTEEN_MANAGER")
      ) {
        const res = await fetch("/api/inventory", { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          setItems(data.items ?? []);
        }
      }
    } finally {
      setAuthLoaded(true);
    }
  }

  useEffect(() => {
    loadInventory();
  }, []);

  const isManager =
    user?.role === "CANTEEN_MANAGER" ||
    user?.accountType === "CANTEEN_MANAGER";

  function openAddModal() {
    setEditingItem(null);
    setItemName("");
    setCategory("Grains");
    setQuantity("10");
    setUnit("kg");
    setMinThreshold("5");
    setCostPerUnit("0");
    setSupplier("");
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(item: InventoryDTO) {
    setEditingItem(item);
    setItemName(item.itemName);
    setCategory(item.category);
    setQuantity(String(item.quantity));
    setUnit(item.unit);
    setMinThreshold(String(item.minThreshold));
    setCostPerUnit(String(item.costPerUnit));
    setSupplier(item.supplier || "");
    setError(null);
    setModalOpen(true);
  }

  async function handleSaveInventory(e: React.FormEvent) {
    e.preventDefault();
    if (!isManager) return;
    setError(null);
    setSaving(true);
    try {
      const payload = {
        ...(editingItem ? { id: editingItem.id } : {}),
        itemName,
        category,
        quantity: Number(quantity || 0),
        unit,
        minThreshold: Number(minThreshold || 5),
        costPerUnit: Number(costPerUnit || 0),
        supplier: supplier.trim() || null,
      };
      const res = await fetch("/api/inventory", {
        method: editingItem ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to save inventory item.");
        return;
      }
      setModalOpen(false);
      loadInventory();
    } catch {
      setError("Network error while saving inventory item.");
    } finally {
      setSaving(false);
    }
  }

  async function adjustStock(item: InventoryDTO, delta: number) {
    if (!isManager) return;
    const nextQty = Math.max(0, item.quantity + delta);
    try {
      const res = await fetch("/api/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, quantity: nextQty }),
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to update stock level."));
        return;
      }
      clearActionError();
      loadInventory();
    } catch {
      reportActionError("Network error while updating stock level.");
    }
  }

  async function handleDelete(id: string) {
    if (!isManager) return;
    try {
      const res = await fetch(`/api/inventory?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to remove inventory item."));
        return;
      }
      clearActionError();
      loadInventory();
    } catch {
      reportActionError("Network error while removing inventory item.");
    }
  }

  const visibleItems = useMemo(() => {
    if (statusFilter === "ALL") return items;
    return items.filter((i) => i.status === statusFilter);
  }, [items, statusFilter]);

  return (
    <DashboardLayout
      title="Inventory"
      subtitle={
        isManager && user?.branchName
          ? `Add, edit and track raw ingredients exclusively for ${user.branchName}`
          : "Canteen stock and ingredient management"
      }
    >
      {authLoaded && !isManager ? (
        <Card className="p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="mt-3 text-base font-extrabold text-[#141728]">
            Canteen Manager Access Only
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Admins do not have permission to add or manage inventory. Only each
            canteen&apos;s Manager can manage inventory for their own canteen.
          </p>
        </Card>
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900">
                <Store className="h-4 w-4 text-emerald-600" />
                <span>
                  {user?.branchName || "Your Canteen"} ({items.length} items)
                </span>
              </div>

              {(["ALL", "LOW_STOCK", "OUT_OF_STOCK", "IN_STOCK"] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      statusFilter === st
                        ? "bg-[#141728] text-white"
                        : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    {st === "ALL" ? "All" : st.replace("_", " ")}
                  </button>
                )
              )}
            </div>

            <Button onClick={openAddModal}>
              <Plus className="h-4 w-4" />
              <span>Add Inventory Item</span>
            </Button>
          </div>

          {visibleItems.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              No inventory items match this filter for{" "}
              {user?.branchName || "your canteen"}.
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleItems.map((item) => (
                <Card key={item.id} className="p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-base font-extrabold text-[#141728]">
                        {item.itemName}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {item.category} • {item.supplier || "Local Supplier"}
                      </p>
                    </div>
                    <Badge
                      variant={
                        item.status === "IN_STOCK"
                          ? "success"
                          : item.status === "LOW_STOCK"
                          ? "warning"
                          : "danger"
                      }
                    >
                      {item.status.replace("_", " ")}
                    </Badge>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                    <div>
                      <p className="text-lg font-extrabold text-[#141728]">
                        {item.quantity} {item.unit}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Min alert: {item.minThreshold} {item.unit}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustStock(item, -1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
                        aria-label="Decrease stock"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustStock(item, 5)}
                        className="flex h-8 items-center gap-1 rounded-lg bg-[#F96D2F] px-2.5 text-xs font-bold text-white hover:bg-[#E45A1E] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />5
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#141728] cursor-pointer"
                        title="Edit item"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="Delete item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}

          <Modal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            title={
              editingItem
                ? `Edit Stock Item: ${editingItem.itemName}`
                : "Add Inventory Item"
            }
          >
            <form onSubmit={handleSaveInventory} className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                Canteen: {user?.branchName || "Your Canteen"}
              </div>
              <Input
                label="Item Name *"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="e.g. Basmati Rice"
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="Category *"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Grains / Dairy"
                />
                <Input
                  label="Unit *"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="kg / liters / pcs"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Input
                  label="Quantity *"
                  type="number"
                  required
                  min={0}
                  step="any"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
                <Input
                  label="Min Alert *"
                  type="number"
                  required
                  min={0}
                  step="any"
                  value={minThreshold}
                  onChange={(e) => setMinThreshold(e.target.value)}
                />
                <Input
                  label="Cost / Unit (₹)"
                  type="number"
                  min={0}
                  step="any"
                  value={costPerUnit}
                  onChange={(e) => setCostPerUnit(e.target.value)}
                />
              </div>
              <Input
                label="Supplier"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                placeholder="e.g. FreshAgro Supplies"
              />
              {error && (
                <p className="text-xs font-semibold text-rose-600">{error}</p>
              )}
              <Button type="submit" isLoading={saving} className="w-full">
                {editingItem ? "Save Changes" : "Save Inventory Item"}
              </Button>
            </form>
          </Modal>
        </>
      )}
    </DashboardLayout>
  );
}
