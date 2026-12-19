"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Boxes,
  Check,
  Download,
  IndianRupee,
  Lock,
  Minus,
  PackageX,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Store,
  Trash2,
  Utensils,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { StatCard } from "@/components/dashboard/StatCard";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { InventoryDTO, InventoryStatus } from "@/types/inventory";
import { MenuItemDTO } from "@/types/menu";
import { fetchAuthSession } from "@/lib/clientCache";
import { SessionUser } from "@/types/user";

const PRESET_CATEGORIES = [
  "Grains",
  "Dairy",
  "Oils & Spices",
  "Vegetables",
  "Beverages",
  "Bakery & Snacks",
  "Packaging",
  "General",
];

function formatISTDate(iso?: string | null) {
  if (!iso) return "Not restocked";
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function csvCell(val: string | number | null | undefined) {
  return `"${String(val ?? "").replace(/"/g, '""')}"`;
}

export default function InventoryPage() {
  const [items, setItems] = useState<InventoryDTO[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItemDTO[]>([]);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<"ALL" | InventoryStatus>("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"ALERT" | "NAME" | "QTY_ASC" | "VALUE_DESC">(
    "ALERT"
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryDTO | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [itemName, setItemName] = useState("");
  const [sku, setSku] = useState("");
  const [categorySelect, setCategorySelect] = useState("Grains");
  const [customCategory, setCustomCategory] = useState("");
  const [quantity, setQuantity] = useState("10");
  const [unit, setUnit] = useState("kg");
  const [minThreshold, setMinThreshold] = useState("5");
  const [costPerUnit, setCostPerUnit] = useState("0");
  const [supplier, setSupplier] = useState("");
  const [menuItemId, setMenuItemId] = useState("");

  const loadInventory = useCallback(async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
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
        const requests: Promise<Response>[] = [
          fetch("/api/inventory", { cache: "no-store" }),
        ];
        if (loggedUser.branchId) {
          requests.push(
            fetch(
              `/api/menu?branchId=${encodeURIComponent(loggedUser.branchId)}`,
              { cache: "no-store" }
            )
          );
        }
        const [invRes, menuRes] = await Promise.all(requests);
        if (invRes.ok) {
          const data = await invRes.json();
          setItems(data.items ?? []);
        }
        if (menuRes && menuRes.ok) {
          const mData = await menuRes.json();
          setMenuItems(mData.items ?? []);
        }
      }
    } finally {
      setAuthLoaded(true);
      if (showSpinner) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const isManager =
    user?.role === "CANTEEN_MANAGER" ||
    user?.accountType === "CANTEEN_MANAGER";

  const stats = useMemo(() => {
    let low = 0;
    let out = 0;
    let inStock = 0;
    let totalValue = 0;
    for (const i of items) {
      totalValue += i.quantity * i.costPerUnit;
      if (i.status === "OUT_OF_STOCK") out += 1;
      else if (i.status === "LOW_STOCK") low += 1;
      else inStock += 1;
    }
    return { total: items.length, low, out, inStock, totalValue };
  }, [items]);

  const categories = useMemo(() => {
    const unique = new Set<string>(PRESET_CATEGORIES);
    for (const i of items) {
      if (i.category.trim()) unique.add(i.category.trim());
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filterCategories = useMemo(() => {
    const unique = new Set<string>();
    for (const i of items) {
      if (i.category.trim()) unique.add(i.category.trim());
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [items]);

  function openAddModal() {
    setEditingItem(null);
    setItemName("");
    setSku("");
    setCategorySelect("Grains");
    setCustomCategory("");
    setQuantity("10");
    setUnit("kg");
    setMinThreshold("5");
    setCostPerUnit("0");
    setSupplier("");
    setMenuItemId("");
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(item: InventoryDTO) {
    setEditingItem(item);
    setItemName(item.itemName);
    setSku(item.sku || "");
    if (categories.includes(item.category)) {
      setCategorySelect(item.category);
      setCustomCategory("");
    } else {
      setCategorySelect("__CUSTOM__");
      setCustomCategory(item.category);
    }
    setQuantity(String(item.quantity));
    setUnit(item.unit);
    setMinThreshold(String(item.minThreshold));
    setCostPerUnit(String(item.costPerUnit));
    setSupplier(item.supplier || "");
    setMenuItemId(item.menuItemId || "");
    setError(null);
    setModalOpen(true);
  }

  async function handleSaveInventory(e: React.FormEvent) {
    e.preventDefault();
    if (!isManager) return;
    setError(null);

    const resolvedCategory =
      categorySelect === "__CUSTOM__"
        ? customCategory.trim()
        : categorySelect;

    if (!resolvedCategory) {
      setError("Please enter a category name.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...(editingItem ? { id: editingItem.id } : {}),
        itemName: itemName.trim(),
        sku: sku.trim() || null,
        category: resolvedCategory,
        quantity: Number(quantity || 0),
        unit: unit.trim(),
        minThreshold: Number(minThreshold || 5),
        costPerUnit: Number(costPerUnit || 0),
        supplier: supplier.trim() || null,
        menuItemId: menuItemId || null,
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
      clearActionError();
      loadInventory();
    } catch {
      setError("Network error while saving inventory item.");
    } finally {
      setSaving(false);
    }
  }

  async function adjustStock(item: InventoryDTO, delta: number) {
    if (!isManager) return;
    setBusyId(item.id);
    try {
      const res = await fetch("/api/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, delta }),
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to update stock level."));
        return;
      }
      const data = await res.json();
      if (data?.item) {
        setItems((prev) =>
          prev.map((x) => (x.id === item.id ? data.item : x))
        );
      } else {
        loadInventory();
      }
      clearActionError();
    } catch {
      reportActionError("Network error while updating stock level.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: string) {
    if (!isManager) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/inventory?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to remove inventory item."));
        return;
      }
      setConfirmDeleteId(null);
      clearActionError();
      setItems((prev) => prev.filter((x) => x.id !== id));
    } catch {
      reportActionError("Network error while removing inventory item.");
    } finally {
      setBusyId(null);
    }
  }

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = items.filter((i) => {
      if (statusFilter !== "ALL" && i.status !== statusFilter) return false;
      if (categoryFilter !== "ALL" && i.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        i.itemName.toLowerCase().includes(q) ||
        (i.sku || "").toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        (i.supplier || "").toLowerCase().includes(q) ||
        (i.menuItem?.name || "").toLowerCase().includes(q)
      );
    });

    const severityRank: Record<InventoryStatus, number> = {
      OUT_OF_STOCK: 0,
      LOW_STOCK: 1,
      IN_STOCK: 2,
    };

    return [...filtered].sort((a, b) => {
      if (sortBy === "NAME") return a.itemName.localeCompare(b.itemName);
      if (sortBy === "QTY_ASC") return a.quantity - b.quantity;
      if (sortBy === "VALUE_DESC") {
        return b.quantity * b.costPerUnit - a.quantity * a.costPerUnit;
      }
      const rDiff = severityRank[a.status] - severityRank[b.status];
      return rDiff !== 0 ? rDiff : a.itemName.localeCompare(b.itemName);
    });
  }, [items, statusFilter, categoryFilter, searchQuery, sortBy]);

  function exportInventoryCsv() {
    const header = [
      "Item Name",
      "SKU",
      "Category",
      "Supplier",
      "Quantity",
      "Unit",
      "Min Alert",
      "Cost Per Unit (INR)",
      "Stock Value (INR)",
      "Status",
      "Linked Dish",
      "Last Restocked (IST)",
    ];
    const rows = visibleItems.map((i) => [
      csvCell(i.itemName),
      csvCell(i.sku || ""),
      csvCell(i.category),
      csvCell(i.supplier || "Local Supplier"),
      csvCell(i.quantity),
      csvCell(i.unit),
      csvCell(i.minThreshold),
      csvCell(i.costPerUnit),
      csvCell(Math.round(i.quantity * i.costPerUnit * 100) / 100),
      csvCell(i.status),
      csvCell(i.menuItem?.name || ""),
      csvCell(formatISTDate(i.lastRestocked)),
    ]);
    const csv = "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = (user?.branchName || "canteen")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    a.href = url;
    a.download = `inventory-${slug}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <DashboardLayout
      title="Inventory"
      subtitle={
        isManager && user?.branchName
          ? `Add, edit and track raw ingredients & valuation exclusively for ${user.branchName}`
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
        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900">
              <Store className="h-4 w-4 text-emerald-600" />
              <span>
                Your Canteen: {user?.branchName || "Assigned Canteen"} ({stats.total}{" "}
                {stats.total === 1 ? "item" : "items"})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadInventory(true)}
                disabled={refreshing}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                />
                <span>Live Sync</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={exportInventoryCsv}
                disabled={visibleItems.length === 0}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export CSV</span>
              </Button>
              <Button onClick={openAddModal}>
                <Plus className="h-4 w-4" />
                <span>Add Inventory Item</span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div
              onClick={() => setStatusFilter("ALL")}
              className="cursor-pointer"
            >
              <StatCard
                title="Total Ingredients"
                value={stats.total}
                subtitle={`${stats.inStock} healthy in stock`}
                icon={<Boxes className="h-5 w-5" />}
                accentBg="bg-slate-100 text-[#141728]"
              />
            </div>
            <div
              onClick={() =>
                setStatusFilter((prev) =>
                  prev === "LOW_STOCK" ? "ALL" : "LOW_STOCK"
                )
              }
              className="cursor-pointer"
            >
              <StatCard
                title="Low Stock Alerts"
                value={stats.low}
                subtitle="At or below threshold"
                icon={<AlertTriangle className="h-5 w-5" />}
                accentBg="bg-amber-50 text-amber-600"
              />
            </div>
            <div
              onClick={() =>
                setStatusFilter((prev) =>
                  prev === "OUT_OF_STOCK" ? "ALL" : "OUT_OF_STOCK"
                )
              }
              className="cursor-pointer"
            >
              <StatCard
                title="Out of Stock"
                value={stats.out}
                subtitle="Needs immediate restock"
                icon={<PackageX className="h-5 w-5" />}
                accentBg="bg-rose-50 text-rose-600"
              />
            </div>
            <StatCard
              title="Stock Valuation"
              value={`₹${Math.round(stats.totalValue).toLocaleString("en-IN")}`}
              subtitle="Live qty × unit cost"
              icon={<IndianRupee className="h-5 w-5" />}
              accentBg="bg-emerald-50 text-emerald-600"
            />
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-2">
              {(["ALL", "LOW_STOCK", "OUT_OF_STOCK", "IN_STOCK"] as const).map(
                (st) => {
                  const count =
                    st === "ALL"
                      ? stats.total
                      : st === "LOW_STOCK"
                      ? stats.low
                      : st === "OUT_OF_STOCK"
                      ? stats.out
                      : stats.inStock;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        statusFilter === st
                          ? "bg-[#141728] text-white"
                          : "border border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      {st === "ALL"
                        ? `All (${count})`
                        : `${st.replace("_", " ")} (${count})`}
                    </button>
                  );
                }
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search item, SKU, supplier, dish..."
                  className="h-9 w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 text-xs font-medium text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#F96D2F]"
                />
              </div>

              {filterCategories.length > 0 && (
                <div className="w-[155px]">
                  <Select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="h-9 text-xs"
                  >
                    <option value="ALL">All Categories</option>
                    {filterCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>
                </div>
              )}

              <div className="w-[145px]">
                <Select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        | "ALERT"
                        | "NAME"
                        | "QTY_ASC"
                        | "VALUE_DESC"
                    )
                  }
                  className="h-9 text-xs"
                >
                  <option value="ALERT">Alerts First</option>
                  <option value="NAME">Name A–Z</option>
                  <option value="QTY_ASC">Lowest Qty</option>
                  <option value="VALUE_DESC">Highest Value</option>
                </Select>
              </div>
            </div>
          </div>

          {visibleItems.length === 0 ? (
            <Card className="p-8 text-center text-sm text-slate-500">
              No inventory items match the current filter for{" "}
              {user?.branchName || "your canteen"}.
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleItems.map((item) => {
                const isBusy = busyId === item.id;
                const stockValue = Math.round(item.quantity * item.costPerUnit);
                const borderTone =
                  item.status === "OUT_OF_STOCK"
                    ? "border-rose-200"
                    : item.status === "LOW_STOCK"
                    ? "border-amber-200"
                    : "";

                return (
                  <Card
                    key={item.id}
                    className={`flex flex-col justify-between p-4 ${borderTone}`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="truncate text-base font-extrabold text-[#141728]">
                              {item.itemName}
                            </h3>
                            {item.sku && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                                {item.sku}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-slate-500">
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

                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        {item.costPerUnit > 0 && (
                          <span className="rounded-lg bg-slate-50 px-2 py-0.5 font-semibold text-slate-700">
                            ₹{item.costPerUnit}/{item.unit} • Value ₹
                            {stockValue.toLocaleString("en-IN")}
                          </span>
                        )}
                        {item.menuItem && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-orange-50 px-2 py-0.5 font-semibold text-[#F96D2F]">
                            <Utensils className="h-3 w-3" />
                            <span>{item.menuItem.name}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <div>
                        <p className="text-lg font-extrabold text-[#141728]">
                          {item.quantity} {item.unit}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Min alert: {item.minThreshold} {item.unit}
                          {item.lastRestocked
                            ? ` • ${formatISTDate(item.lastRestocked)}`
                            : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={isBusy || item.quantity <= 0}
                          onClick={() => adjustStock(item, -1)}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label="Decrease stock by 1"
                          title="-1"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => adjustStock(item, 5)}
                          className="flex h-8 cursor-pointer items-center gap-0.5 rounded-lg bg-[#F96D2F] px-2 text-xs font-bold text-white hover:bg-[#E45A1E] disabled:opacity-50"
                          title="+5"
                        >
                          <Plus className="h-3 w-3" />5
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => adjustStock(item, 10)}
                          className="flex h-8 cursor-pointer items-center gap-0.5 rounded-lg border border-orange-200 bg-orange-50 px-2 text-xs font-bold text-[#F96D2F] hover:bg-orange-100 disabled:opacity-50"
                          title="+10"
                        >
                          +10
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditModal(item)}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#141728] disabled:opacity-50"
                          title="Edit item"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>

                        {confirmDeleteId === item.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDelete(item.id)}
                              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg bg-rose-600 px-2 text-[11px] font-bold text-white hover:bg-rose-700"
                            >
                              <Check className="h-3 w-3" />
                              <span>Del</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="h-7 cursor-pointer rounded-lg border border-slate-200 px-1.5 text-[11px] font-semibold text-slate-600"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(item.id)}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                            title="Delete item"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <Input
                    label="Item Name *"
                    required
                    value={itemName}
                    onChange={(e) => setItemName(e.target.value)}
                    placeholder="e.g. Basmati Rice"
                  />
                </div>
                <Input
                  label="SKU Code"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="e.g. GRN-01"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Select
                  label="Category *"
                  value={categorySelect}
                  onChange={(e) => setCategorySelect(e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Custom Category</option>
                </Select>
                <Input
                  label="Unit *"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="kg / liters / pcs"
                />
              </div>

              {categorySelect === "__CUSTOM__" && (
                <Input
                  label="Custom Category Name *"
                  required
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="e.g. Frozen Goods"
                />
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Input
                  label="Supplier"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  placeholder="e.g. FreshAgro Supplies"
                />
                <Select
                  label="Linked Menu Dish (Optional)"
                  value={menuItemId}
                  onChange={(e) => setMenuItemId(e.target.value)}
                >
                  <option value="">None (General Stock)</option>
                  {menuItems.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </Select>
              </div>

              {error && (
                <p className="text-xs font-semibold text-rose-600">{error}</p>
              )}
              <Button type="submit" isLoading={saving} className="w-full">
                {editingItem ? "Save Changes" : "Save Inventory Item"}
              </Button>
            </form>
          </Modal>
        </div>
      )}
    </DashboardLayout>
  );
}
