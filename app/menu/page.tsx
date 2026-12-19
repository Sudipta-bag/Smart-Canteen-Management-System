"use client";

import {
  clearActionError,
  readApiError,
  reportActionError,
} from "@/lib/actionFeedback";
import { prepareUploadImage } from "@/lib/clientImage";
import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Clock,
  ImagePlus,
  Lock,
  Pencil,
  Plus,
  Star,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Modal } from "@/components/ui/Modal";
import {
  DishIllustration,
  getFoodImagePath,
  VegIndicator,
} from "@/components/menu/FoodArtwork";
import { CanteenHoursCard } from "@/components/canteenx/CanteenHoursCard";
import {
  ReviewsModalTarget,
  ReviewsSheetModal,
} from "@/components/canteenx/ReviewsSheetModal";
import { MenuItemDTO } from "@/types/menu";
import { fetchAuthSession } from "@/lib/clientCache";
import { SessionUser } from "@/types/user";

export default function MenuManagementPage() {
  const [items, setItems] = useState<MenuItemDTO[]>([]);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItemDTO | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [quickUploadingId, setQuickUploadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reviewsTarget, setReviewsTarget] = useState<ReviewsModalTarget | null>(
    null
  );

  const [name, setName] = useState("");
  const [category, setCategory] = useState("Breakfast");
  const [customCategoryMode, setCustomCategoryMode] = useState(false);
  const [customCategory, setCustomCategory] = useState("");
  const [price, setPrice] = useState("");
  const [prepTimeMins, setPrepTimeMins] = useState("10");
  const [description, setDescription] = useState("");
  const [isVeg, setIsVeg] = useState(true);
  const [isAvailable, setIsAvailable] = useState(true);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);

  const modalFileRef = useRef<HTMLInputElement | null>(null);

  async function loadMenu() {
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
        const menuRes = await fetch("/api/menu?all=true", { cache: "no-store" });
        if (menuRes.ok) {
          const data = await menuRes.json();
          setItems(data.items ?? []);
        }
      }
    } finally {
      setAuthLoaded(true);
    }
  }

  useEffect(() => {
    loadMenu();
  }, []);

  const isManager =
    user?.role === "CANTEEN_MANAGER" ||
    user?.accountType === "CANTEEN_MANAGER";

  const BASE_CATEGORIES = [
    "Breakfast",
    "Lunch",
    "Snacks",
    "Beverages",
    "Dinner",
    "Combos",
    "Desserts",
  ];

  const availableCategories = React.useMemo(() => {
    const merged = [...BASE_CATEGORIES];
    for (const it of items) {
      const cat = it.category?.trim();
      if (cat && !merged.includes(cat)) {
        merged.push(cat);
      }
    }
    return merged;
  }, [items]);

  function openAddModal() {
    setEditingItem(null);
    setName("");
    setCategory(availableCategories[0] || "Breakfast");
    setCustomCategoryMode(false);
    setCustomCategory("");
    setPrice("");
    setPrepTimeMins("10");
    setDescription("");
    setIsVeg(true);
    setIsAvailable(true);
    setImageUrl(null);
    setLocalPreview(null);
    setError(null);
    setModalOpen(true);
  }

  function openEditModal(item: MenuItemDTO) {
    setEditingItem(item);
    setName(item.name);
    setCategory(item.category);
    setCustomCategoryMode(false);
    setCustomCategory("");
    setPrice(String(item.price));
    setPrepTimeMins(String(item.prepTimeMins || 10));
    setDescription(item.description || "");
    setIsVeg(item.isVeg);
    setIsAvailable(item.isAvailable);
    setImageUrl(item.image || null);
    setLocalPreview(getFoodImagePath(item.iconKey, item.image, item.name));
    setError(null);
    setModalOpen(true);
  }

  async function uploadPhotoFile(file: File): Promise<string | null> {
    const optimized = await prepareUploadImage(file);
    const formData = new FormData();
    formData.append("file", optimized);
    const res = await fetch("/api/menu/upload", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Failed to upload photo.");
    }
    return data.url as string;
  }

  async function handleModalPhotoPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingPhoto(true);
    try {
      const preview = URL.createObjectURL(file);
      setLocalPreview(preview);
      const uploadedUrl = await uploadPhotoFile(file);
      setImageUrl(uploadedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload photo.");
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  }

  async function handleQuickPhotoChange(
    item: MenuItemDTO,
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file || !isManager) return;
    setQuickUploadingId(item.id);
    try {
      const uploadedUrl = await uploadPhotoFile(file);
      if (uploadedUrl) {
        await fetch("/api/menu", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id, image: uploadedUrl }),
        });
        await loadMenu();
      }
    } catch (err) {
      reportActionError(err instanceof Error ? err.message : "Unable to update photo.");
    } finally {
      setQuickUploadingId(null);
      e.target.value = "";
    }
  }

  async function handleToggleAvailability(item: MenuItemDTO) {
    if (!isManager) return;
    try {
      const res = await fetch("/api/menu", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, isAvailable: !item.isAvailable }),
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to update dish availability."));
        return;
      }
      clearActionError();
      loadMenu();
    } catch {
      reportActionError("Network error while updating dish availability.");
    }
  }

  async function handleSaveDish(e: React.FormEvent) {
    e.preventDefault();
    if (!isManager) return;
    setError(null);

    const resolvedCategory = customCategoryMode
      ? customCategory.trim()
      : category.trim();
    if (!resolvedCategory) {
      setError("Please select or enter a dish category.");
      return;
    }

    setSaving(true);
    try {
      if (editingItem) {
        const res = await fetch("/api/menu", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: editingItem.id,
            name,
            category: resolvedCategory,
            price: Number(price),
            prepTimeMins: Number(prepTimeMins || 10),
            description,
            isVeg,
            isAvailable,
            image: imageUrl,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Unable to update dish.");
          return;
        }
      } else {
        const res = await fetch("/api/menu", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            category: resolvedCategory,
            price: Number(price),
            prepTimeMins: Number(prepTimeMins || 10),
            description,
            isVeg,
            image: imageUrl,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Unable to add dish.");
          return;
        }
      }
      setModalOpen(false);
      loadMenu();
    } catch {
      setError("Network error while saving dish.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!isManager) return;
    try {
      const res = await fetch(`/api/menu?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        reportActionError(await readApiError(res, "Unable to remove dish."));
        return;
      }
      clearActionError();
      loadMenu();
    } catch {
      reportActionError("Network error while removing dish.");
    }
  }

  return (
    <DashboardLayout
      title="Menu Manager"
      subtitle={
        isManager && user?.branchName
          ? `Add, edit, delete dishes, upload photos & set IST hours for ${user.branchName}`
          : "Canteen-specific dish management"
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
            Admins do not have permission to add or manage menu items. Only each
            canteen&apos;s Manager can manage dishes for their own canteen.
          </p>
        </Card>
      ) : (
        <>
          {isManager && <CanteenHoursCard />}

          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-900">
              <Store className="h-4 w-4 text-emerald-600" />
              <span>
                Your Canteen: {user?.branchName || "Assigned Canteen"} (
                {items.length} dishes)
              </span>
            </div>

            <Button onClick={openAddModal}>
              <Plus className="h-4 w-4" />
              <span>Add Dish</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => {
              const imgSrc = getFoodImagePath(item.iconKey, item.image, item.name);
              const quickInputId = `quick-photo-${item.id}`;
              const isUploadingThis = quickUploadingId === item.id;
              return (
                <Card key={item.id} className="overflow-hidden">
                  <div className="group/img relative flex h-40 w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#FFF1E8] via-[#FFF6F0] to-[#FFE8DA]">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={item.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover/img:scale-105"
                      />
                    ) : (
                      <DishIllustration iconKey={item.iconKey} />
                    )}

                    <div className="pointer-events-none absolute top-2.5 left-2.5 z-10">
                      <Badge variant={item.isAvailable ? "success" : "danger"}>
                        {item.isAvailable ? "Available" : "Unavailable"}
                      </Badge>
                    </div>

                    <div className="pointer-events-none absolute top-2.5 right-2.5 z-10">
                      <VegIndicator isVeg={item.isVeg} />
                    </div>

                    <input
                      id={quickInputId}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => handleQuickPhotoChange(item, e)}
                    />
                    <div
                      className={`absolute inset-0 z-20 flex p-2.5 lg:items-center lg:justify-center lg:p-0 transition-opacity duration-200 pointer-events-none lg:pointer-events-auto ${
                        isUploadingThis
                          ? "opacity-100 items-center justify-center bg-[#141728]/55 backdrop-blur-[2px] pointer-events-auto"
                          : "items-end justify-start opacity-100 lg:bg-[#141728]/55 lg:backdrop-blur-[2px] lg:opacity-0 lg:group-hover/img:opacity-100 lg:focus-within:opacity-100"
                      }`}
                    >
                      <label
                        htmlFor={quickInputId}
                        className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg lg:rounded-xl bg-white/95 backdrop-blur-sm px-2.5 py-1.5 lg:px-4 lg:py-2 text-[11px] lg:text-xs font-extrabold text-[#141728] shadow-lg ring-1 ring-black/5 transition hover:bg-[#F96D2F] hover:text-white cursor-pointer"
                      >
                        <Camera className="h-3.5 w-3.5 lg:h-4 lg:w-4" />
                        <span className="lg:hidden">
                          {isUploadingThis ? "Uploading..." : "Photo"}
                        </span>
                        <span className="hidden lg:inline">
                          {isUploadingThis ? "Uploading Photo..." : "Change Photo"}
                        </span>
                      </label>
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-[#141728]">
                          {item.name}
                        </h3>
                        <p className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                          <span>{item.category}</span>
                          <span>•</span>
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="h-3 w-3" />
                            {item.prepTimeMins} mins
                          </span>
                          <span>•</span>
                          <button
                            type="button"
                            onClick={() =>
                              setReviewsTarget({
                                type: "MENU_ITEM",
                                id: item.id,
                                title: item.name,
                                subtitle: `${item.category} • ₹${item.price}`,
                                currentRating: item.rating,
                              })
                            }
                            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-bold cursor-pointer ${
                              (item._count?.reviews ?? 0) > 0
                                ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            }`}
                          >
                            <Star
                              className={`h-3 w-3 ${
                                (item._count?.reviews ?? 0) > 0
                                  ? "fill-emerald-600 text-emerald-600"
                                  : "fill-amber-400 text-amber-400"
                              }`}
                            />
                            {(item._count?.reviews ?? 0) > 0 ? (
                              <>
                                <span>{item.rating.toFixed(1)}</span>
                                <span>({item._count?.reviews})</span>
                              </>
                            ) : (
                              <span>No ratings</span>
                            )}
                          </button>
                        </p>
                      </div>
                      <span className="text-base font-extrabold text-[#F96D2F]">
                        ₹{item.price}
                      </span>
                    </div>

                    <p className="mt-2 text-xs text-slate-500 line-clamp-2 min-h-[2rem]">
                      {item.description || "Campus canteen specialty"}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleAvailability(item)}
                      >
                        {item.isAvailable ? "Mark Unavailable" : "Mark Available"}
                      </Button>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditModal(item)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Edit</span>
                        </Button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Delete dish"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>

          <Modal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            title={editingItem ? `Edit Dish: ${editingItem.name}` : "Add New Menu Item"}
          >
            <form onSubmit={handleSaveDish} className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                Canteen: {user?.branchName || "Your Canteen"}
              </div>

              {/* Photo Picker from File Explorer */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  Dish Photo (Choose from File Explorer)
                </label>
                <div className="flex items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-3">
                  <div className="relative flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white border border-slate-200">
                    {localPreview ? (
                      <img
                        src={localPreview}
                        alt="Preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <ImagePlus className="h-6 w-6 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 space-y-1.5">
                    <input
                      ref={modalFileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      onChange={handleModalPhotoPick}
                      className="hidden"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        isLoading={uploadingPhoto}
                        onClick={() => modalFileRef.current?.click()}
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>
                          {localPreview ? "Change Photo" : "Choose Photo"}
                        </span>
                      </Button>
                      {(imageUrl || localPreview) && (
                        <button
                          type="button"
                          onClick={() => {
                            setImageUrl(null);
                            setLocalPreview(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                          Remove
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400">
                      JPG, PNG, WebP, or GIF up to 5 MB
                    </p>
                  </div>
                </div>
              </div>

              <Input
                label="Dish Name *"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Chole Bhature"
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Select
                  label="Category"
                  value={customCategoryMode ? "__custom__" : category}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === "__custom__") {
                      setCustomCategoryMode(true);
                    } else {
                      setCustomCategoryMode(false);
                      setCategory(val);
                    }
                  }}
                >
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value="__custom__">+ Custom Category</option>
                </Select>
                <Input
                  label="Price (₹) *"
                  type="number"
                  required
                  min={1}
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="60"
                />
                <Input
                  label="Prep (mins)"
                  type="number"
                  min={1}
                  value={prepTimeMins}
                  onChange={(e) => setPrepTimeMins(e.target.value)}
                  placeholder="10"
                />
              </div>
              {customCategoryMode && (
                <Input
                  label="Custom Category Name *"
                  required
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder="e.g. South Indian, Chinese, Combos"
                />
              )}
              <Input
                label="Description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short appetizing description"
              />
              <div className="flex flex-wrap items-center gap-5">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={isVeg}
                    onChange={(e) => setIsVeg(e.target.checked)}
                  />
                  Vegetarian Dish
                </label>
                {editingItem && (
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={isAvailable}
                      onChange={(e) => setIsAvailable(e.target.checked)}
                    />
                    Available for Ordering
                  </label>
                )}
              </div>
              {error && (
                <p className="text-xs font-semibold text-rose-600">{error}</p>
              )}
              <Button
                type="submit"
                isLoading={saving || uploadingPhoto}
                className="w-full"
              >
                {editingItem ? "Save Changes" : "Save Menu Item"}
              </Button>
            </form>
          </Modal>

          <ReviewsSheetModal
            target={reviewsTarget}
            onClose={() => setReviewsTarget(null)}
          />
        </>
      )}
    </DashboardLayout>
  );
}
