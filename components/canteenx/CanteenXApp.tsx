"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Clock,
  Leaf,
  MapPin,
  Phone,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
} from "lucide-react";
import { BranchDTO, CartItem, MenuItemDTO } from "@/types/menu";
import { OrderDTO, PaymentMethod } from "@/types/order";
import { TableDTO } from "@/types/table";
import { SessionUser } from "@/types/user";
import { CategoryFilter } from "@/components/menu/CategoryFilter";
import { MenuGrid } from "@/components/menu/MenuGrid";
import { Modal } from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { CanteenNavbar } from "./CanteenNavbar";
import { LandingView } from "./LandingView";
import { BranchSelector } from "./BranchSelector";
import { CartDrawer } from "./CartDrawer";
import { PaymentMeta, PaymentView } from "./PaymentView";
import { CouponView } from "./CouponView";
import { OrderReviewModal, ReviewSubmitResponse } from "./OrderReviewPanel";
import { ReviewsModalTarget, ReviewsSheetModal } from "./ReviewsSheetModal";

type FlowStep = "branches" | "menu" | "payment" | "coupon";

export function CanteenXApp() {
  const router = useRouter();
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [step, setStep] = useState<FlowStep>("branches");

  const [branches, setBranches] = useState<BranchDTO[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<BranchDTO | null>(null);
  const [branchMenuItems, setBranchMenuItems] = useState<MenuItemDTO[]>([]);
  const [tables, setTables] = useState<TableDTO[]>([]);

  const [activeCategory, setActiveCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [vegOnly, setVegOnly] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderType, setOrderType] = useState<"TAKEAWAY" | "DINE_IN">("TAKEAWAY");
  const [selectedTableId, setSelectedTableId] = useState("");
  const [orderNotes, setOrderNotes] = useState("");

  const [placingOrder, setPlacingOrder] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderDTO | null>(null);

  const [myOrdersOpen, setMyOrdersOpen] = useState(false);
  const [myOrders, setMyOrders] = useState<OrderDTO[]>([]);
  const [loadingMenu, setLoadingMenu] = useState(false);
  const [reviewOrderTarget, setReviewOrderTarget] = useState<OrderDTO | null>(null);
  const [reviewsModalTarget, setReviewsModalTarget] =
    useState<ReviewsModalTarget | null>(null);
  const [platformSettings, setPlatformSettings] = useState<{
    allowUpiPayment: boolean;
    allowCashPayment: boolean;
    orderingEnabled: boolean;
    maintenanceMessage: string;
    allowReviews: boolean;
  }>({
    allowUpiPayment: true,
    allowCashPayment: true,
    orderingEnabled: true,
    maintenanceMessage: "",
    allowReviews: true,
  });

  const redirectForRole = useCallback(
    (loggedUser: SessionUser): boolean => {
      if (loggedUser.accountType === "ADMIN" || loggedUser.role === "ADMIN") {
        router.replace("/dashboard");
        return true;
      }
      if (
        loggedUser.accountType === "CANTEEN_MANAGER" ||
        loggedUser.role === "CANTEEN_MANAGER"
      ) {
        router.replace("/menu");
        return true;
      }
      if (
        loggedUser.accountType === "CAFETERIA_STAFF" ||
        loggedUser.role === "CAFETERIA_STAFF"
      ) {
        router.replace("/kitchen");
        return true;
      }
      if (
        loggedUser.accountType === "UNIVERSITY" ||
        loggedUser.role === "UNIVERSITY"
      ) {
        router.replace("/university");
        return true;
      }
      if (
        loggedUser.accountType === "ACCOUNTS" ||
        loggedUser.role === "ACCOUNTS"
      ) {
        router.replace("/accounts");
        return true;
      }
      if (
        loggedUser.accountType === "DEPARTMENT" ||
        loggedUser.role === "DEPARTMENT"
      ) {
        const allowOrder =
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("order") === "1";
        if (!allowOrder) {
          router.replace("/department-portal");
          return true;
        }
      }
      return false;
    },
    [router]
  );

  const loadSessionAndCatalog = useCallback(async () => {
    try {
      const [sessionRes, menuRes, settingsRes] = await Promise.all([
        fetch("/api/auth/login", { cache: "no-store" }),
        fetch("/api/menu", { cache: "no-store" }),
        fetch("/api/settings", { cache: "no-store" }),
      ]);
      if (settingsRes.ok) {
        const sd = await settingsRes.json();
        if (sd?.settings) {
          setPlatformSettings({
            allowUpiPayment: sd.settings.allowUpiPayment ?? true,
            allowCashPayment: sd.settings.allowCashPayment ?? true,
            orderingEnabled: sd.settings.orderingEnabled ?? true,
            maintenanceMessage: sd.settings.maintenanceMessage ?? "",
            allowReviews: sd.settings.allowReviews ?? true,
          });
        }
      }
      const sessionData = await sessionRes.json();
      if (sessionData.authenticated && sessionData.user) {
        const loggedUser: SessionUser = sessionData.user;
        if (redirectForRole(loggedUser)) {
          return;
        }
        setUser(loggedUser);
        if (
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("myOrders") === "1"
        ) {
          setMyOrdersOpen(true);
          fetch("/api/orders?mine=true")
            .then((r) => r.json())
            .then((d) => setMyOrders(Array.isArray(d.orders) ? d.orders : []))
            .catch(() => setMyOrders([]));
        }
      }

      const menuData = await menuRes.json();
      if (Array.isArray(menuData.branches)) {
        setBranches(menuData.branches);
      }
    } catch (error) {
      console.error("Failed to initialize CanteenX:", error);
    } finally {
      setLoadingInitial(false);
    }
  }, [redirectForRole]);

  useEffect(() => {
    loadSessionAndCatalog();
  }, [loadSessionAndCatalog]);

  const syncLiveStorefront = useCallback(async () => {
    if (!user) return;
    try {
      if (step === "branches") {
        const res = await fetch("/api/menu", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.branches)) {
          setBranches(data.branches);
        }
      } else if (step === "menu" && selectedBranch) {
        const [menuRes, tableRes] = await Promise.all([
          fetch(`/api/menu?branchId=${encodeURIComponent(selectedBranch.id)}&all=true`, {
            cache: "no-store",
          }),
          fetch(`/api/tables?branchId=${encodeURIComponent(selectedBranch.id)}`, {
            cache: "no-store",
          }),
        ]);
        if (menuRes.ok) {
          const data = await menuRes.json();
          if (Array.isArray(data.branches)) {
            setBranches(data.branches);
            const updatedBranch = data.branches.find(
              (b: BranchDTO) => b.id === selectedBranch.id
            );
            if (updatedBranch) {
              setSelectedBranch(updatedBranch);
            }
          }
          if (Array.isArray(data.items)) {
            const liveItems: MenuItemDTO[] = data.items;
            setBranchMenuItems(liveItems);
            const itemMap = new Map(liveItems.map((i) => [i.id, i]));
            setCart((prev) =>
              prev
                .map((c) => {
                  const fresh = itemMap.get(c.menuItem.id);
                  if (!fresh || !fresh.isAvailable) return null;
                  return { ...c, menuItem: fresh };
                })
                .filter((c): c is CartItem => Boolean(c))
            );
          }
        }
        if (tableRes.ok) {
          const tableData = await tableRes.json();
          if (Array.isArray(tableData.tables)) {
            const liveTables: TableDTO[] = tableData.tables;
            setTables(liveTables);
            setSelectedTableId((prevId) => {
              if (!prevId) return "";
              const match = liveTables.find((t) => t.id === prevId);
              return match && match.status === "AVAILABLE" ? prevId : "";
            });
          }
        }
      }
    } catch {
      // ignore transient background poll errors
    }
  }, [user, step, selectedBranch]);

  useEffect(() => {
    if (!user || (step !== "branches" && step !== "menu")) return;
    const interval = setInterval(syncLiveStorefront, 5000);
    const onFocus = () => syncLiveStorefront();
    const onVisible = () => {
      if (document.visibilityState === "visible") syncLiveStorefront();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user, step, syncLiveStorefront]);

  async function handleSelectBranch(branch: BranchDTO) {
    if (!branch.isOpen) return;
    setSelectedBranch(branch);
    setOrderType(branch.acceptTakeaway !== false ? "TAKEAWAY" : "DINE_IN");
    setActiveCategory("All");
    setSearchQuery("");
    setVegOnly(false);
    setCart([]);
    setLoadingMenu(true);
    setStep("menu");
    window.scrollTo({ top: 0, behavior: "smooth" });

    try {
      const [menuRes, tableRes] = await Promise.all([
        fetch(`/api/menu?branchId=${encodeURIComponent(branch.id)}&all=true`, {
          cache: "no-store",
        }),
        fetch(`/api/tables?branchId=${encodeURIComponent(branch.id)}`, {
          cache: "no-store",
        }),
      ]);
      const data = await menuRes.json();
      setBranchMenuItems(Array.isArray(data.items) ? data.items : []);
      if (Array.isArray(data.branches)) {
        const freshBranch = data.branches.find((b: BranchDTO) => b.id === branch.id);
        if (freshBranch) setSelectedBranch(freshBranch);
      }
      const tableData = await tableRes.json();
      setTables(Array.isArray(tableData.tables) ? tableData.tables : []);
      setSelectedTableId("");
    } catch {
      setBranchMenuItems([]);
      setTables([]);
    } finally {
      setLoadingMenu(false);
    }
  }

  async function handleOpenMyOrders() {
    if (!user) return;
    setMyOrdersOpen(true);
    try {
      const res = await fetch("/api/orders?mine=true", { cache: "no-store" });
      const data = await res.json();
      setMyOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setMyOrders([]);
    }
  }

  useEffect(() => {
    if (!myOrdersOpen || !user) return;
    const timer = setInterval(() => {
      fetch("/api/orders?mine=true", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d && Array.isArray(d.orders)) setMyOrders(d.orders);
        })
        .catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [myOrdersOpen, user]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setCart([]);
    setSelectedBranch(null);
    setBranchMenuItems([]);
    setConfirmedOrder(null);
    setStep("branches");
  }

  function addToCart(menuItem: MenuItemDTO) {
    setCart((prev) => {
      const existing = prev.find((c) => c.menuItem.id === menuItem.id);
      if (existing) {
        return prev.map((c) =>
          c.menuItem.id === menuItem.id
            ? { ...c, quantity: c.quantity + 1 }
            : c
        );
      }
      return [...prev, { menuItem, quantity: 1 }];
    });
  }

  function incrementItem(menuItemId: string) {
    setCart((prev) =>
      prev.map((c) =>
        c.menuItem.id === menuItemId ? { ...c, quantity: c.quantity + 1 } : c
      )
    );
  }

  function decrementItem(menuItemId: string) {
    setCart((prev) =>
      prev
        .map((c) =>
          c.menuItem.id === menuItemId
            ? { ...c, quantity: c.quantity - 1 }
            : c
        )
        .filter((c) => c.quantity > 0)
    );
  }

  function removeItem(menuItemId: string) {
    setCart((prev) => prev.filter((c) => c.menuItem.id !== menuItemId));
  }

  function handleReviewSubmitted(orderId: string, result: ReviewSubmitResponse) {
    setConfirmedOrder((prev) =>
      prev && prev.id === orderId ? { ...prev, reviews: result.orderReviews } : prev
    );
    setReviewOrderTarget((prev) =>
      prev && prev.id === orderId ? { ...prev, reviews: result.orderReviews } : prev
    );
    setMyOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, reviews: result.orderReviews } : o
      )
    );

    if (typeof result.branchRating === "number") {
      setBranches((prev) =>
        prev.map((b) =>
          b.id === result.branchId
            ? {
                ...b,
                rating: result.branchRating!,
                _count: {
                  menuItems: b._count?.menuItems ?? 0,
                  orders: b._count?.orders,
                  tables: b._count?.tables,
                  reviews: result.branchReviewCount,
                },
              }
            : b
        )
      );
      setSelectedBranch((prev) =>
        prev && prev.id === result.branchId
          ? {
              ...prev,
              rating: result.branchRating!,
              _count: {
                menuItems: prev._count?.menuItems ?? 0,
                orders: prev._count?.orders,
                tables: prev._count?.tables,
                reviews: result.branchReviewCount,
              },
            }
          : prev
      );
    }

    if (result.updatedMenuItems.length > 0) {
      const updatedMap = new Map(
        result.updatedMenuItems.map((u) => [u.id, u])
      );
      setBranchMenuItems((prev) =>
        prev.map((item) => {
          const fresh = updatedMap.get(item.id);
          if (!fresh) return item;
          return {
            ...item,
            rating: fresh.rating,
            _count: {
              ...(item._count ?? {}),
              reviews: fresh.reviewCount,
            },
          };
        })
      );
    }

    window.dispatchEvent(new Event("canteen-updated"));
  }

  async function handlePayNow(paymentMethod: PaymentMethod, paymentMeta?: PaymentMeta) {
    if (cart.length === 0 || !user) return;

    setPlacingOrder(true);
    setPaymentError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: selectedBranch?.id,
          customerId: user.customerId,
          tableId:
            orderType === "DINE_IN" && selectedTableId
              ? selectedTableId
              : undefined,
          orderType,
          paymentMethod,
          gatewayOrderId: paymentMeta?.gatewayOrderId,
          upiApp: paymentMeta?.upiApp,
          upiId: paymentMeta?.upiId,
          notes: orderNotes.trim() || undefined,
          items: cart.map((c) => ({
            menuItemId: c.menuItem.id,
            quantity: c.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPaymentError(data.error || "Payment failed. Please try again.");
        return;
      }

      setConfirmedOrder(data.order);
      setCart([]);
      setSelectedTableId("");
      setOrderNotes("");
      setStep("coupon");
      window.scrollTo({ top: 0, behavior: "smooth" });

      if (selectedBranch?.id) {
        fetch(`/api/tables?branchId=${encodeURIComponent(selectedBranch.id)}`, {
          cache: "no-store",
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((td) => {
            if (td && Array.isArray(td.tables)) setTables(td.tables);
          })
          .catch(() => {});
      }

      const sessionRes = await fetch("/api/auth/login", { cache: "no-store" });
      const sessionData = await sessionRes.json();
      if (sessionData.authenticated && sessionData.user) {
        const loggedUser: SessionUser = sessionData.user;
        if (!redirectForRole(loggedUser)) {
          setUser(loggedUser);
        }
      }
    } catch {
      setPaymentError("Network error while confirming your order.");
    } finally {
      setPlacingOrder(false);
    }
  }

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartTotal = useMemo(() => {
    const subtotal = cart.reduce(
      (sum, item) => sum + item.menuItem.price * item.quantity,
      0
    );
    const gstPercent = selectedBranch?.gstPercent ?? 5;
    const packaging =
      orderType === "TAKEAWAY"
        ? Math.round(Math.max(0, selectedBranch?.packagingCharge ?? 0))
        : 0;
    return subtotal + Math.round((subtotal * gstPercent) / 100) + packaging;
  }, [cart, selectedBranch, orderType]);

  const cartQuantities = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of cart) {
      map[c.menuItem.id] = c.quantity;
    }
    return map;
  }, [cart]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(branchMenuItems.map((m) => m.category)));
    return ["All", ...unique];
  }, [branchMenuItems]);

  const filteredMenuItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return branchMenuItems.filter((item) => {
      if (activeCategory !== "All" && item.category !== activeCategory) {
        return false;
      }
      if (vegOnly && !item.isVeg) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.description || "").toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [branchMenuItems, activeCategory, vegOnly, searchQuery]);

  if (loadingInitial) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F9FC]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-3 border-[#F96D2F] border-t-transparent" />
          <p className="text-sm font-bold text-[#141728]">
            Loading CanteenX...
          </p>
        </div>
      </div>
    );
  }

  // 1. Unauthenticated Landing Page (Login / Sign Up ONLY — no canteens or menus)
  if (!user) {
    return (
      <div className="min-h-screen bg-[#F8F9FC]">
        <CanteenNavbar
          user={null}
          onLogout={handleLogout}
          onOpenLogin={() => {
            document
              .getElementById("landing-auth-card")
              ?.scrollIntoView({ behavior: "smooth" });
          }}
        />
        <LandingView
          onLoginSuccess={(loggedInUser) => {
            window.dispatchEvent(new Event("canteen-updated"));
            if (redirectForRole(loggedInUser)) {
              return;
            }
            setUser(loggedInUser);
            setStep("branches");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      </div>
    );
  }

  // 4. Order Confirmed / Digital QR Coupon
  if (step === "coupon" && confirmedOrder) {
    return (
      <>
        <CouponView
          order={confirmedOrder}
          onViewOrders={handleOpenMyOrders}
          onOrderMore={() => {
            setConfirmedOrder(null);
            setStep(selectedBranch ? "menu" : "branches");
          }}
          onReviewSubmitted={(res) =>
            handleReviewSubmitted(confirmedOrder.id, res)
          }
        />
        <MyOrdersModal
          open={myOrdersOpen}
          onClose={() => setMyOrdersOpen(false)}
          orders={myOrders}
          onSelectCoupon={(order) => {
            setConfirmedOrder(order);
            setMyOrdersOpen(false);
          }}
          onRateOrder={(order) => {
            setMyOrdersOpen(false);
            setReviewOrderTarget(order);
          }}
        />
        <OrderReviewModal
          open={Boolean(reviewOrderTarget)}
          order={reviewOrderTarget}
          onClose={() => setReviewOrderTarget(null)}
          onSubmitted={(res) => {
            if (reviewOrderTarget) {
              handleReviewSubmitted(reviewOrderTarget.id, res);
            }
          }}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F9FC] pb-24 sm:pb-10">
      <CanteenNavbar
        user={user}
        backLabel={
          step === "payment"
            ? "Menu"
            : step === "menu"
            ? "Canteens"
            : undefined
        }
              onBack={
                step === "payment"
                  ? () => setStep("menu")
                  : step === "menu"
                  ? () => {
                      setSearchQuery("");
                      setStep("branches");
                      syncLiveStorefront();
                    }
                  : undefined
              }
        cartCount={step === "menu" ? cartCount : 0}
        onOpenCart={step === "menu" ? () => setCartOpen(true) : undefined}
        onOpenMyOrders={handleOpenMyOrders}
        onLogout={handleLogout}
        searchQuery={step === "menu" ? searchQuery : undefined}
        onSearchChange={step === "menu" ? setSearchQuery : undefined}
      />

      {!platformSettings.orderingEnabled && (
        <div className="mx-auto mt-4 max-w-7xl px-4 sm:px-6">
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-900 shadow-xs">
            Notice: {platformSettings.maintenanceMessage || "Campus ordering is temporarily paused by administration."}
          </div>
        </div>
      )}

      {/* 2. After Login -> Choose Your Canteen (NO Menu yet) */}
      {step === "branches" && (
        <BranchSelector
          branches={branches}
          selectedBranchId={selectedBranch?.id}
          onSelectBranch={handleSelectBranch}
          onViewReviews={(branch) =>
            setReviewsModalTarget({
              type: "BRANCH",
              id: branch.id,
              title: branch.name,
              subtitle: branch.location,
              currentRating: branch.rating,
            })
          }
        />
      )}

      {/* 3. After Selecting Canteen -> Show Menu */}
      {step === "menu" && selectedBranch && (
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 pb-20">
          <div className="mb-6 rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5 shadow-xs">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-3.5">
                {selectedBranch.image && (
                  <img
                    src={selectedBranch.image}
                    alt={selectedBranch.name}
                    className="hidden sm:block h-16 w-20 shrink-0 rounded-xl object-cover border border-slate-200"
                  />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-[#141728]">
                      {selectedBranch.name}
                    </h1>
                    <Badge variant="success">Open Now</Badge>
                    <button
                      type="button"
                      onClick={() =>
                        setReviewsModalTarget({
                          type: "BRANCH",
                          id: selectedBranch.id,
                          title: selectedBranch.name,
                          subtitle: selectedBranch.location,
                          currentRating: selectedBranch.rating,
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold shadow-xs transition cursor-pointer ${
                        (selectedBranch._count?.reviews ?? 0) > 0
                          ? "bg-emerald-600 text-white hover:bg-emerald-700"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      <Star
                        className={`h-3 w-3 ${
                          (selectedBranch._count?.reviews ?? 0) > 0
                            ? "fill-white text-white"
                            : "fill-amber-400 text-amber-400"
                        }`}
                      />
                      {(selectedBranch._count?.reviews ?? 0) > 0 ? (
                        <>
                          <span>{selectedBranch.rating.toFixed(1)}</span>
                          <span className="font-semibold text-emerald-100">
                            ({selectedBranch._count?.reviews})
                          </span>
                        </>
                      ) : (
                        <span>No reviews yet</span>
                      )}
                    </button>
                  </div>
                  {selectedBranch.description && (
                    <p className="mt-0.5 text-xs text-slate-600">
                      {selectedBranch.description}
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#F96D2F]" />
                      {selectedBranch.location}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {selectedBranch.openHours} (IST)
                    </span>
                    {selectedBranch.contactPhone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5 text-slate-400" />
                        {selectedBranch.contactPhone}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="relative flex-1 sm:w-64">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search dosa, biryani, chai..."
                    className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-3 text-sm text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#F96D2F] focus:bg-white"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setVegOnly((v) => !v)}
                  className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer ${
                    vegOnly
                      ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                  }`}
                >
                  <Leaf className="h-3.5 w-3.5 text-emerald-600" />
                  Pure Veg
                </button>
              </div>
            </div>

            <div className="mt-4 border-t border-slate-100 pt-3">
              <CategoryFilter
                categories={categories}
                activeCategory={activeCategory}
                onSelectCategory={setActiveCategory}
              />
            </div>
          </div>

          {loadingMenu ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-64 animate-pulse rounded-2xl bg-slate-200/70"
                />
              ))}
            </div>
          ) : (
            <MenuGrid
              items={filteredMenuItems}
              activeCategory={activeCategory}
              cartQuantities={cartQuantities}
              onAdd={addToCart}
              onIncrement={incrementItem}
              onDecrement={decrementItem}
              onViewReviews={(item) =>
                setReviewsModalTarget({
                  type: "MENU_ITEM",
                  id: item.id,
                  title: item.name,
                  subtitle: `${selectedBranch.name} • ₹${item.price}`,
                  currentRating: item.rating,
                })
              }
            />
          )}
        </main>
      )}

      {step === "payment" && selectedBranch && (
        <PaymentView
          branchId={selectedBranch.id}
          branchName={selectedBranch.name}
          items={cart}
          walletBalance={user.walletBalance ?? 0}
          orderType={orderType}
          tableId={selectedTableId}
          gstPercent={selectedBranch.gstPercent ?? 5}
          packagingCharge={selectedBranch.packagingCharge ?? 0}
          allowUpiPayment={platformSettings.allowUpiPayment}
          allowCashPayment={platformSettings.allowCashPayment}
          loading={placingOrder}
          error={paymentError}
          onPayNow={handlePayNow}
        />
      )}

      {step === "menu" && cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-4 right-4 left-4 z-40 mx-auto max-w-xl">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-[#141728] px-5 py-3.5 text-white shadow-2xl ring-1 ring-white/15 transition hover:bg-[#1B1F36] cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F96D2F] text-white">
                <ShoppingBag className="h-4 w-4" />
              </div>
              <div className="text-left">
                <p className="text-xs font-bold text-slate-300">
                  {cartCount} {cartCount === 1 ? "item" : "items"} in cart
                </p>
                <p className="text-sm font-extrabold text-white">
                  ₹{cartTotal}{" "}
                  <span className="text-[11px] font-normal text-slate-400">
                    (incl. GST)
                  </span>
                </p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#F96D2F] px-3.5 py-2 text-xs font-extrabold text-white">
              <span>View Cart</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      )}

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        branchName={selectedBranch?.name || "Canteen"}
        acceptDineIn={selectedBranch?.acceptDineIn ?? true}
        acceptTakeaway={selectedBranch?.acceptTakeaway ?? true}
        gstPercent={selectedBranch?.gstPercent ?? 5}
        packagingCharge={selectedBranch?.packagingCharge ?? 0}
        orderType={orderType}
        onOrderTypeChange={(nextType) => {
          setOrderType(nextType);
          if (nextType === "TAKEAWAY") setSelectedTableId("");
        }}
        tables={tables}
        selectedTableId={selectedTableId}
        onSelectTableId={setSelectedTableId}
        notes={orderNotes}
        onNotesChange={setOrderNotes}
        onIncrement={incrementItem}
        onDecrement={decrementItem}
        onRemove={removeItem}
        onProceedToPayment={() => {
          setCartOpen(false);
          setPaymentError(null);
          setStep("payment");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      <MyOrdersModal
        open={myOrdersOpen}
        onClose={() => setMyOrdersOpen(false)}
        orders={myOrders}
        onSelectCoupon={(order) => {
          setConfirmedOrder(order);
          setMyOrdersOpen(false);
          setStep("coupon");
        }}
        onRateOrder={(order) => {
          setMyOrdersOpen(false);
          setReviewOrderTarget(order);
        }}
      />

      <OrderReviewModal
        open={Boolean(reviewOrderTarget)}
        order={reviewOrderTarget}
        onClose={() => setReviewOrderTarget(null)}
        onSubmitted={(res) => {
          if (reviewOrderTarget) {
            handleReviewSubmitted(reviewOrderTarget.id, res);
          }
        }}
      />

      <ReviewsSheetModal
        target={reviewsModalTarget}
        onClose={() => setReviewsModalTarget(null)}
      />
    </div>
  );
}

function MyOrdersModal({
  open,
  onClose,
  orders,
  onSelectCoupon,
  onRateOrder,
}: {
  open: boolean;
  onClose: () => void;
  orders: OrderDTO[];
  onSelectCoupon: (order: OrderDTO) => void;
  onRateOrder: (order: OrderDTO) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="My Campus Orders">
      {orders.length === 0 ? (
        <div className="py-8 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[#F96D2F]" />
          <p className="mt-2 text-sm font-bold text-[#141728]">
            No orders placed yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Select a canteen branch to place your first pre-order!
          </p>
        </div>
      ) : (
        <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
          {orders.map((order) => {
            const branchReview = order.reviews?.find(
              (r) => r.targetType === "BRANCH"
            );
            const hasAnyReview = (order.reviews?.length ?? 0) > 0;

            return (
              <div
                key={order.id}
                className="rounded-xl border border-slate-200 p-3.5 hover:border-[#F96D2F]/50 transition"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-extrabold text-[#141728]">
                      {order.orderNumber}
                    </p>
                    <p className="text-xs text-slate-500">
                      {order.branch?.name || "Canteen"} •{" "}
                      {new Date(order.createdAt).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                  <Badge
                    variant={
                      order.status === "COMPLETED" || order.status === "READY"
                        ? "success"
                        : "orange"
                    }
                  >
                    {order.status}
                  </Badge>
                </div>
                <p className="mt-2 text-xs text-slate-600">
                  {order.items
                    .map((i) => `${i.menuItem?.name || "Item"} × ${i.quantity}`)
                    .join(", ")}
                </p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
                  <span className="text-sm font-extrabold text-[#F96D2F]">
                    ₹{order.totalAmount}
                  </span>
                  <div className="flex items-center gap-2">
                    {order.status !== "CANCELLED" && (
                      <button
                        type="button"
                        onClick={() => onRateOrder(order)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold transition cursor-pointer ${
                          hasAnyReview
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "bg-amber-50 text-amber-700 hover:bg-amber-100"
                        }`}
                      >
                        <Star
                          className={`h-3 w-3 ${
                            hasAnyReview
                              ? "fill-emerald-600 text-emerald-600"
                              : "fill-amber-500 text-amber-500"
                          }`}
                        />
                        <span>
                          {branchReview
                            ? `Rated ${branchReview.rating}★ • Edit`
                            : hasAnyReview
                            ? "Rated • Edit"
                            : "Rate & Review"}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelectCoupon(order)}
                      className="text-xs font-bold text-[#141728] hover:text-[#F96D2F] cursor-pointer"
                    >
                      Show QR Coupon →
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
