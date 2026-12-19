"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Clock,
  Leaf,
  MapPin,
  Phone,
  Search,
  ShoppingBag,
  Star,
} from "lucide-react";
import { BranchDTO, CartItem, MenuItemDTO } from "@/types/menu";
import { OrderDTO, PaymentMethod } from "@/types/order";
import { TableDTO } from "@/types/table";
import { SessionUser } from "@/types/user";
import { CategoryFilter } from "@/components/menu/CategoryFilter";
import { MenuGrid } from "@/components/menu/MenuGrid";
import { Badge } from "@/components/ui/Badge";
import {
  fetchAuthSession,
  fetchJsonCached,
  invalidateClientCache,
  updateCachedAuthSession,
} from "@/lib/clientCache";
import { CanteenNavbar } from "./CanteenNavbar";
import { AppFooter } from "@/components/layout/AppFooter";
import { LandingView } from "./LandingView";
import { BranchSelector } from "./BranchSelector";
import { CartDrawer } from "./CartDrawer";
import { PaymentMeta, PaymentView } from "./PaymentView";
import { CouponView } from "./CouponView";
import { MyOrdersModal, ReorderPayload } from "./MyOrdersPanel";
import { OrderReviewModal, ReviewSubmitResponse } from "./OrderReviewPanel";
import { ReviewsModalTarget, ReviewsSheetModal } from "./ReviewsSheetModal";

type FlowStep = "branches" | "menu" | "payment" | "coupon";

interface CxHistoryState {
  cxStep?: FlowStep;
  branchId?: string | null;
  cartOpen?: boolean;
  myOrdersOpen?: boolean;
  reviewOrderId?: string | null;
  reviewsModal?: ReviewsModalTarget | null;
  couponOrderNumber?: string | null;
}

function buildStepUrl(nextStep: FlowStep, branch?: BranchDTO | null, orderNumber?: string | null) {
  if (typeof window === "undefined") return "/";
  const url = new URL(window.location.href);
  url.searchParams.delete("branch");
  url.searchParams.delete("step");
  url.searchParams.delete("order");
  url.searchParams.delete("myOrders");
  if (nextStep === "menu" && branch) {
    url.searchParams.set("branch", branch.slug || branch.id);
  } else if (nextStep === "payment" && branch) {
    url.searchParams.set("branch", branch.slug || branch.id);
    url.searchParams.set("step", "payment");
  } else if (nextStep === "coupon" && orderNumber) {
    url.searchParams.set("order", orderNumber);
  }
  return `${url.pathname}${url.search}`;
}

export function CanteenXApp() {
  const router = useRouter();
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [redirectingPortal, setRedirectingPortal] = useState(false);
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
  const [reorderNotice, setReorderNotice] = useState<string | null>(null);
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

  const branchesRef = useRef<BranchDTO[]>([]);
  branchesRef.current = branches;
  const selectedBranchRef = useRef<BranchDTO | null>(null);
  selectedBranchRef.current = selectedBranch;
  const myOrdersRef = useRef<OrderDTO[]>([]);
  myOrdersRef.current = myOrders;
  const stepRef = useRef<FlowStep>("branches");
  stepRef.current = step;
  const cartRef = useRef<CartItem[]>([]);
  cartRef.current = cart;
  const confirmedOrderRef = useRef<OrderDTO | null>(null);
  confirmedOrderRef.current = confirmedOrder;
  const userRef = useRef<SessionUser | null>(null);
  userRef.current = user;
  const branchMenuCacheRef = useRef<
    Map<string, { items: MenuItemDTO[]; tables: TableDTO[] }>
  >(new Map());
  const lastSyncMsRef = useRef<number>(0);
  const placingOrderLockRef = useRef(false);
  const checkoutKeyRef = useRef<string>("");

  const loadBranchMenuAndTables = useCallback(async (branch: BranchDTO) => {
    const cached = branchMenuCacheRef.current.get(branch.id);
    if (cached) {
      setBranchMenuItems(cached.items);
      setTables(cached.tables);
      setLoadingMenu(false);
    } else {
      setLoadingMenu(true);
    }
    try {
      const [menuRes, tableRes] = await Promise.all([
        fetch(`/api/menu?branchId=${encodeURIComponent(branch.id)}&all=true`, {
          cache: "no-store",
        }),
        fetch(`/api/tables?branchId=${encodeURIComponent(branch.id)}`, {
          cache: "no-store",
        }),
      ]);
      const [data, tableData] = await Promise.all([
        menuRes.json(),
        tableRes.json(),
      ]);
      const items = Array.isArray(data.items) ? data.items : [];
      const nextTables = Array.isArray(tableData.tables) ? tableData.tables : [];
      branchMenuCacheRef.current.set(branch.id, { items, tables: nextTables });
      setBranchMenuItems(items);
      setTables(nextTables);
      if (Array.isArray(data.branches)) {
        const freshBranch = data.branches.find((b: BranchDTO) => b.id === branch.id);
        if (freshBranch) setSelectedBranch(freshBranch);
      }
    } catch {
      if (!cached) {
        setBranchMenuItems([]);
        setTables([]);
      }
    } finally {
      setLoadingMenu(false);
    }
  }, []);

  const pushCxHistory = useCallback(
    (nextState: CxHistoryState, nextUrl?: string) => {
      if (typeof window === "undefined") return;
      const merged: CxHistoryState = {
        cxStep: nextState.cxStep ?? stepRef.current,
        branchId:
          nextState.branchId !== undefined
            ? nextState.branchId
            : selectedBranchRef.current?.id ?? null,
        cartOpen: Boolean(nextState.cartOpen),
        myOrdersOpen: Boolean(nextState.myOrdersOpen),
        reviewOrderId: nextState.reviewOrderId ?? null,
        reviewsModal: nextState.reviewsModal ?? null,
        couponOrderNumber: nextState.couponOrderNumber ?? null,
      };
      window.history.pushState(merged, "", nextUrl ?? window.location.href);
    },
    []
  );

  const replaceCxHistory = useCallback(
    (nextState: CxHistoryState, nextUrl?: string) => {
      if (typeof window === "undefined") return;
      const merged: CxHistoryState = {
        cxStep: nextState.cxStep ?? stepRef.current,
        branchId:
          nextState.branchId !== undefined
            ? nextState.branchId
            : selectedBranchRef.current?.id ?? null,
        cartOpen: Boolean(nextState.cartOpen),
        myOrdersOpen: Boolean(nextState.myOrdersOpen),
        reviewOrderId: nextState.reviewOrderId ?? null,
        reviewsModal: nextState.reviewsModal ?? null,
        couponOrderNumber: nextState.couponOrderNumber ?? null,
      };
      window.history.replaceState(merged, "", nextUrl ?? window.location.href);
    },
    []
  );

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
      const sessionData = await fetchAuthSession(true);
      if (sessionData.authenticated && sessionData.user) {
        const loggedUser: SessionUser = sessionData.user;
        if (redirectForRole(loggedUser)) {
          setRedirectingPortal(true);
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

      const [menuData, sd] = await Promise.all([
        fetchJsonCached<{ branches?: BranchDTO[] }>("/api/menu", 10_000).catch(
          () => ({ branches: [] })
        ),
        fetchJsonCached<{
          settings?: {
            allowUpiPayment?: boolean;
            allowCashPayment?: boolean;
            orderingEnabled?: boolean;
            maintenanceMessage?: string;
            allowReviews?: boolean;
          };
        }>("/api/settings", 30_000).catch(() => null),
      ]);
      if (sd?.settings) {
        setPlatformSettings({
          allowUpiPayment: sd.settings.allowUpiPayment ?? true,
          allowCashPayment: sd.settings.allowCashPayment ?? true,
          orderingEnabled: sd.settings.orderingEnabled ?? true,
          maintenanceMessage: sd.settings.maintenanceMessage ?? "",
          allowReviews: sd.settings.allowReviews ?? true,
        });
      }

      const loadedBranches: BranchDTO[] = Array.isArray(menuData.branches)
        ? menuData.branches
        : [];
      setBranches(loadedBranches);

      // Restore deep-linked order coupon or canteen if ?order=... or ?branch=... is present and user is signed in
      if (
        typeof window !== "undefined" &&
        sessionData.authenticated &&
        sessionData.user
      ) {
        const params = new URLSearchParams(window.location.search);
        const orderParam = params.get("order");
        const branchParam = params.get("branch");
        const matchedBranch = branchParam
          ? loadedBranches.find(
              (b) =>
                (b.slug === branchParam || b.id === branchParam) && b.isOpen
            )
          : undefined;

        let restoredOrder = false;
        if (orderParam && orderParam !== "1") {
          try {
            const ordRes = await fetch(
              `/api/orders/${encodeURIComponent(orderParam)}`,
              { cache: "no-store" }
            );
            if (ordRes.ok) {
              const ordData = await ordRes.json();
              if (ordData?.order) {
                setConfirmedOrder(ordData.order);
                setStep("coupon");
                window.history.replaceState(
                  {
                    cxStep: "coupon",
                    branchId: ordData.order.branch?.id ?? null,
                    couponOrderNumber: ordData.order.orderNumber,
                  } satisfies CxHistoryState,
                  "",
                  buildStepUrl("coupon", matchedBranch, ordData.order.orderNumber)
                );
                restoredOrder = true;
              }
            }
          } catch {
            // ignore deep-link restore failure
          }
        }

        if (!restoredOrder && matchedBranch) {
          let pendingReorder: ReorderPayload | null = null;
          try {
            const rawReorder = window.sessionStorage.getItem("canteenx_pending_reorder");
            if (rawReorder) {
              const parsed = JSON.parse(rawReorder) as ReorderPayload;
              if (parsed?.branch?.id === matchedBranch.id && Array.isArray(parsed.items)) {
                pendingReorder = parsed;
              }
              window.sessionStorage.removeItem("canteenx_pending_reorder");
            }
          } catch {
            // ignore storage errors
          }

          setSelectedBranch(matchedBranch);
          setOrderType(
            matchedBranch.acceptTakeaway !== false ? "TAKEAWAY" : "DINE_IN"
          );
          setStep("menu");
          if (pendingReorder) {
            setCart(
              pendingReorder.items.map((it) => ({
                menuItem: it.menuItem,
                quantity: it.quantity,
              }))
            );
            setCartOpen(true);
            const notes: string[] = [];
            if (pendingReorder.unavailableItems.length > 0) {
              notes.push(
                `Unavailable items skipped: ${pendingReorder.unavailableItems.join(", ")}`
              );
            }
            if (pendingReorder.priceChanges.length > 0) {
              notes.push(
                `Updated prices: ${pendingReorder.priceChanges
                  .map((p) => `${p.name} (₹${p.oldPrice} → ₹${p.newPrice})`)
                  .join(", ")}`
              );
            }
            if (notes.length > 0) setReorderNotice(notes.join(" • "));
          }
          window.history.replaceState(
            {
              cxStep: "menu",
              branchId: matchedBranch.id,
              cartOpen: Boolean(pendingReorder),
            } satisfies CxHistoryState,
            "",
            buildStepUrl("menu", matchedBranch)
          );
          loadBranchMenuAndTables(matchedBranch);
        } else if (!restoredOrder && !window.history.state?.cxStep) {
          window.history.replaceState(
            {
              cxStep: "branches",
              branchId: null,
              myOrdersOpen: params.get("myOrders") === "1",
            } satisfies CxHistoryState,
            "",
            window.location.href
          );
        }
      }
    } catch (error) {
      console.error("Failed to initialize CanteenX:", error);
    } finally {
      setLoadingInitial(false);
    }
  }, [redirectForRole, loadBranchMenuAndTables]);

  useEffect(() => {
    loadSessionAndCatalog();
  }, [loadSessionAndCatalog]);

  // Listen to Mobile Back Gesture / Browser Back & Forward buttons
  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      if (!userRef.current) return;
      const state = (event.state || {}) as CxHistoryState;
      const targetStep: FlowStep = state.cxStep || "branches";

      // Sync overlay modals/drawers first
      setCartOpen(Boolean(state.cartOpen));
      setMyOrdersOpen(Boolean(state.myOrdersOpen));
      setReviewsModalTarget(state.reviewsModal ?? null);

      if (state.reviewOrderId) {
        const matchOrder = myOrdersRef.current.find(
          (o) => o.id === state.reviewOrderId
        );
        setReviewOrderTarget(matchOrder ?? null);
      } else {
        setReviewOrderTarget(null);
      }

      if (targetStep === "branches") {
        setSearchQuery("");
        setPaymentError(null);
        setStep("branches");
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      if (targetStep === "menu") {
        setPaymentError(null);
        if (state.branchId && selectedBranchRef.current?.id !== state.branchId) {
          const matchBranch = branchesRef.current.find(
            (b) => b.id === state.branchId
          );
          if (matchBranch) {
            setSelectedBranch(matchBranch);
            setOrderType(
              matchBranch.acceptTakeaway !== false ? "TAKEAWAY" : "DINE_IN"
            );
            setActiveCategory("All");
            setSearchQuery("");
            setVegOnly(false);
            loadBranchMenuAndTables(matchBranch);
          } else {
            setStep("branches");
            return;
          }
        }
        setStep("menu");
        return;
      }

      if (targetStep === "payment") {
        if (cartRef.current.length === 0) {
          const fallbackStep: FlowStep = selectedBranchRef.current
            ? "menu"
            : "branches";
          setPaymentError(null);
          setStep(fallbackStep);
          window.history.replaceState(
            {
              cxStep: fallbackStep,
              branchId: selectedBranchRef.current?.id ?? null,
            } satisfies CxHistoryState,
            "",
            buildStepUrl(fallbackStep, selectedBranchRef.current)
          );
          return;
        }
        setStep("payment");
        return;
      }

      if (targetStep === "coupon") {
        if (confirmedOrderRef.current) {
          setStep("coupon");
          return;
        }
        if (state.couponOrderNumber) {
          fetch(`/api/orders/${encodeURIComponent(state.couponOrderNumber)}`, {
            cache: "no-store",
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
              if (d?.order) {
                setConfirmedOrder(d.order);
                setStep("coupon");
              } else {
                const fallbackStep: FlowStep = selectedBranchRef.current
                  ? "menu"
                  : "branches";
                setStep(fallbackStep);
              }
            })
            .catch(() => {
              const fallbackStep: FlowStep = selectedBranchRef.current
                ? "menu"
                : "branches";
              setStep(fallbackStep);
            });
          return;
        }
        const fallbackStep: FlowStep = selectedBranchRef.current
          ? "menu"
          : "branches";
        setStep(fallbackStep);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [loadBranchMenuAndTables]);

  useEffect(() => {
    if (step === "payment" && (cart.length === 0 || !selectedBranch)) {
      const fallbackStep: FlowStep = selectedBranch ? "menu" : "branches";
      setPaymentError(null);
      setStep(fallbackStep);
      replaceCxHistory(
        { cxStep: fallbackStep, branchId: selectedBranch?.id ?? null },
        buildStepUrl(fallbackStep, selectedBranch)
      );
      return;
    }
    if (step === "menu" && !selectedBranch) {
      setStep("branches");
      replaceCxHistory({ cxStep: "branches", branchId: null }, "/");
      return;
    }
    if (step === "coupon" && !confirmedOrder) {
      const fallbackStep: FlowStep = selectedBranch ? "menu" : "branches";
      setStep(fallbackStep);
      replaceCxHistory(
        { cxStep: fallbackStep, branchId: selectedBranch?.id ?? null },
        buildStepUrl(fallbackStep, selectedBranch)
      );
    }
  }, [step, cart.length, selectedBranch, confirmedOrder, replaceCxHistory]);

  const syncLiveStorefront = useCallback(async (force = false) => {
    const activeUser = userRef.current;
    const activeStep = stepRef.current;
    const activeBranch = selectedBranchRef.current;
    if (!activeUser) return;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }
    const now = Date.now();
    if (!force && now - lastSyncMsRef.current < 4000) {
      return;
    }
    lastSyncMsRef.current = now;

    try {
      if (activeStep === "branches") {
        const res = await fetch("/api/menu", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data.branches)) {
          setBranches(data.branches);
        }
      } else if (activeStep === "menu" && activeBranch) {
        const [menuRes, tableRes] = await Promise.all([
          fetch(`/api/menu?branchId=${encodeURIComponent(activeBranch.id)}&all=true`, {
            cache: "no-store",
          }),
          fetch(`/api/tables?branchId=${encodeURIComponent(activeBranch.id)}`, {
            cache: "no-store",
          }),
        ]);
        let nextItemsForCache: MenuItemDTO[] | null = null;
        let nextTablesForCache: TableDTO[] | null = null;
        if (menuRes.ok) {
          const data = await menuRes.json();
          if (Array.isArray(data.branches)) {
            setBranches(data.branches);
            const updatedBranch = data.branches.find(
              (b: BranchDTO) => b.id === activeBranch.id
            );
            if (updatedBranch) {
              setSelectedBranch(updatedBranch);
            }
          }
          if (Array.isArray(data.items)) {
            const liveItems: MenuItemDTO[] = data.items;
            nextItemsForCache = liveItems;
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
            nextTablesForCache = liveTables;
            setTables(liveTables);
            setSelectedTableId((prevId) => {
              if (!prevId) return "";
              const match = liveTables.find((t) => t.id === prevId);
              return match && match.status === "AVAILABLE" ? prevId : "";
            });
          }
        }
        if (nextItemsForCache && nextTablesForCache) {
          branchMenuCacheRef.current.set(activeBranch.id, {
            items: nextItemsForCache,
            tables: nextTablesForCache,
          });
        }
      }
    } catch {
      // ignore transient background poll errors
    }
  }, []);

  useEffect(() => {
    if (!user || (step !== "branches" && step !== "menu")) return;
    const interval = setInterval(() => syncLiveStorefront(false), 15_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") syncLiveStorefront(false);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user, step, syncLiveStorefront]);

  const handleSelectBranch = useCallback(
    async (branch: BranchDTO) => {
      if (!branch.isOpen) return;
      setSelectedBranch(branch);
      setOrderType(branch.acceptTakeaway !== false ? "TAKEAWAY" : "DINE_IN");
      setActiveCategory("All");
      setSearchQuery("");
      setVegOnly(false);
      setCart([]);
      setSelectedTableId("");
      setStep("menu");
      pushCxHistory(
        { cxStep: "menu", branchId: branch.id },
        buildStepUrl("menu", branch)
      );
      window.scrollTo(0, 0);
      await loadBranchMenuAndTables(branch);
    },
    [loadBranchMenuAndTables, pushCxHistory]
  );

  function handleBackToBranches() {
    if (
      typeof window !== "undefined" &&
      window.history.state?.cxStep === "menu" &&
      window.history.length > 1
    ) {
      window.history.back();
      return;
    }
    setSearchQuery("");
    setCartOpen(false);
    setStep("branches");
    replaceCxHistory({ cxStep: "branches", branchId: null }, "/");
    syncLiveStorefront();
  }

  function handleBackToMenu() {
    if (
      typeof window !== "undefined" &&
      window.history.state?.cxStep === "payment" &&
      window.history.length > 1
    ) {
      window.history.back();
      return;
    }
    setPaymentError(null);
    setStep("menu");
    replaceCxHistory(
      { cxStep: "menu", branchId: selectedBranch?.id ?? null },
      buildStepUrl("menu", selectedBranch)
    );
  }

  function handleOpenCart() {
    setCartOpen(true);
    pushCxHistory({ cxStep: step, cartOpen: true });
  }

  function handleCloseCart() {
    if (typeof window !== "undefined" && window.history.state?.cartOpen) {
      window.history.back();
      return;
    }
    setCartOpen(false);
  }

  async function handleOpenMyOrders() {
    if (!user) return;
    setMyOrdersOpen(true);
    pushCxHistory({ cxStep: step, myOrdersOpen: true });
    try {
      const res = await fetch("/api/orders?mine=true", { cache: "no-store" });
      const data = await res.json();
      setMyOrders(Array.isArray(data.orders) ? data.orders : []);
    } catch {
      setMyOrders([]);
    }
  }

  function handleCloseMyOrders() {
    if (typeof window !== "undefined" && window.history.state?.myOrdersOpen) {
      window.history.back();
      return;
    }
    setMyOrdersOpen(false);
  }

  function handleOpenReviewsModal(target: ReviewsModalTarget) {
    setReviewsModalTarget(target);
    pushCxHistory({ cxStep: step, reviewsModal: target });
  }

  function handleCloseReviewsModal() {
    if (typeof window !== "undefined" && window.history.state?.reviewsModal) {
      window.history.back();
      return;
    }
    setReviewsModalTarget(null);
  }

  function handleCloseReviewOrder() {
    if (typeof window !== "undefined" && window.history.state?.reviewOrderId) {
      window.history.back();
      return;
    }
    setReviewOrderTarget(null);
  }

  async function handleLogout() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        cache: "no-store",
      });
    } catch {
      // Proceed with local session reset even if network fails
    } finally {
      updateCachedAuthSession(null);
      invalidateClientCache();
      branchMenuCacheRef.current.clear();
      setUser(null);
      setCart([]);
      setMyOrders([]);
      setTables([]);
      setPaymentError(null);
      setSelectedBranch(null);
      setBranchMenuItems([]);
      setConfirmedOrder(null);
      setCartOpen(false);
      setMyOrdersOpen(false);
      setStep("branches");
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("canteen-auth-changed"));
        window.history.replaceState({}, "", "/");
      }
    }
  }

  const addToCart = useCallback((menuItem: MenuItemDTO) => {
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
  }, []);

  const incrementItem = useCallback((menuItemId: string) => {
    setCart((prev) =>
      prev.map((c) =>
        c.menuItem.id === menuItemId ? { ...c, quantity: c.quantity + 1 } : c
      )
    );
  }, []);

  const decrementItem = useCallback((menuItemId: string) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.menuItem.id === menuItemId
            ? { ...c, quantity: c.quantity - 1 }
            : c
        )
        .filter((c) => c.quantity > 0)
    );
  }, []);

  const removeItem = useCallback((menuItemId: string) => {
    setCart((prev) => prev.filter((c) => c.menuItem.id !== menuItemId));
  }, []);

  const handleReorder = useCallback(
    async (payload: ReorderPayload) => {
      setSelectedBranch(payload.branch);
      setOrderType(
        payload.branch.acceptTakeaway !== false ? "TAKEAWAY" : "DINE_IN"
      );
      setActiveCategory("All");
      setSearchQuery("");
      setVegOnly(false);
      setSelectedTableId("");
      setCart(
        payload.items.map((it) => ({
          menuItem: it.menuItem,
          quantity: it.quantity,
        }))
      );
      setMyOrdersOpen(false);
      setConfirmedOrder(null);
      setStep("menu");
      setCartOpen(true);

      const notes: string[] = [];
      if (payload.unavailableItems.length > 0) {
        notes.push(
          `Unavailable items skipped: ${payload.unavailableItems.join(", ")}`
        );
      }
      if (payload.priceChanges.length > 0) {
        notes.push(
          `Updated prices: ${payload.priceChanges
            .map((p) => `${p.name} (₹${p.oldPrice} → ₹${p.newPrice})`)
            .join(", ")}`
        );
      }
      setReorderNotice(notes.length > 0 ? notes.join(" • ") : null);

      replaceCxHistory(
        { cxStep: "menu", branchId: payload.branch.id, cartOpen: true },
        buildStepUrl("menu", payload.branch)
      );
      await loadBranchMenuAndTables(payload.branch);
    },
    [loadBranchMenuAndTables, replaceCxHistory]
  );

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
    if (cart.length === 0 || !user || placingOrderLockRef.current) return;
    placingOrderLockRef.current = true;

    if (!checkoutKeyRef.current) {
      checkoutKeyRef.current =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    }
    const idempotencyKey = paymentMeta?.gatewayOrderId || checkoutKeyRef.current;

    setPlacingOrder(true);
    setPaymentError(null);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-idempotency-key": idempotencyKey,
        },
        body: JSON.stringify({
          idempotencyKey,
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
        checkoutKeyRef.current = "";
        setPaymentError(data.error || "Payment failed. Please try again.");
        return;
      }

      checkoutKeyRef.current = "";
      setConfirmedOrder(data.order);
      setCart([]);
      setSelectedTableId("");
      setOrderNotes("");
      setStep("coupon");
      replaceCxHistory(
        {
          cxStep: "coupon",
          branchId: selectedBranch?.id ?? null,
          couponOrderNumber: data.order.orderNumber,
        },
        buildStepUrl("coupon", selectedBranch, data.order.orderNumber)
      );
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

      const sessionData = await fetchAuthSession(true);
      if (sessionData.authenticated && sessionData.user) {
        const loggedUser: SessionUser = sessionData.user;
        if (!redirectForRole(loggedUser)) {
          setUser(loggedUser);
        }
      }
    } catch {
      checkoutKeyRef.current = "";
      setPaymentError("Network error while confirming your order.");
    } finally {
      placingOrderLockRef.current = false;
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

  if (loadingInitial || redirectingPortal) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F8F9FC]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-3 border-[#F96D2F] border-t-transparent" />
          <p className="text-sm font-bold text-[#141728]">
            {redirectingPortal ? "Opening your portal..." : "Loading CanteenX..."}
          </p>
        </div>
      </div>
    );
  }

  // 1. Unauthenticated Landing Page (Login / Sign Up ONLY — no canteens or menus)
  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col bg-[#F8F9FC]">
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
            updateCachedAuthSession(loggedInUser);
            window.dispatchEvent(new Event("canteen-updated"));
            if (redirectForRole(loggedInUser)) {
              return;
            }
            setUser(loggedInUser);
            setStep("branches");
            replaceCxHistory({ cxStep: "branches", branchId: null }, "/");
            window.scrollTo(0, 0);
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
          onBack={() => {
            if (
              typeof window !== "undefined" &&
              window.history.state?.cxStep === "coupon" &&
              window.history.length > 1
            ) {
              window.history.back();
              return;
            }
            const nextStep = selectedBranch ? "menu" : "branches";
            setConfirmedOrder(null);
            setStep(nextStep);
            replaceCxHistory(
              { cxStep: nextStep, branchId: selectedBranch?.id ?? null },
              buildStepUrl(nextStep, selectedBranch)
            );
          }}
          onViewOrders={handleOpenMyOrders}
          onOrderMore={() => {
            const nextStep = selectedBranch ? "menu" : "branches";
            setConfirmedOrder(null);
            setStep(nextStep);
            replaceCxHistory(
              { cxStep: nextStep, branchId: selectedBranch?.id ?? null },
              buildStepUrl(nextStep, selectedBranch)
            );
          }}
          onReviewSubmitted={(res) =>
            handleReviewSubmitted(confirmedOrder.id, res)
          }
          onOrderUpdated={(updated) => {
            setConfirmedOrder(updated);
            setMyOrders((prev) =>
              prev.map((o) => (o.id === updated.id ? updated : o))
            );
          }}
        />
        <MyOrdersModal
          open={myOrdersOpen}
          onClose={handleCloseMyOrders}
          orders={myOrders}
          onOrdersChange={setMyOrders}
          onSelectCoupon={(order) => {
            setConfirmedOrder(order);
            setMyOrdersOpen(false);
            replaceCxHistory(
              {
                cxStep: "coupon",
                branchId: selectedBranch?.id ?? null,
                couponOrderNumber: order.orderNumber,
              },
              buildStepUrl("coupon", selectedBranch, order.orderNumber)
            );
          }}
          onRateOrder={(order) => {
            setMyOrdersOpen(false);
            setReviewOrderTarget(order);
            replaceCxHistory({
              cxStep: "coupon",
              reviewOrderId: order.id,
              couponOrderNumber: confirmedOrder.orderNumber,
            });
          }}
          onReorder={handleReorder}
        />
        <OrderReviewModal
          open={Boolean(reviewOrderTarget)}
          order={reviewOrderTarget}
          onClose={handleCloseReviewOrder}
          onSubmitted={(res) => {
            if (reviewOrderTarget) {
              handleReviewSubmitted(reviewOrderTarget.id, res);
            }
          }}
        />
      </>
    );
  }

  const showFloatingCartBar = step === "menu" && cartCount > 0 && !cartOpen;

  return (
    <div className="flex min-h-dvh flex-col bg-[#F8F9FC]">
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
            ? handleBackToMenu
            : step === "menu"
            ? handleBackToBranches
            : undefined
        }
        cartCount={step === "menu" ? cartCount : 0}
        onOpenCart={step === "menu" ? handleOpenCart : undefined}
        onOpenMyOrders={handleOpenMyOrders}
        onLogout={handleLogout}
        searchQuery={step === "menu" ? searchQuery : undefined}
        onSearchChange={step === "menu" ? setSearchQuery : undefined}
      />

      {!platformSettings.orderingEnabled && (
        <div className="mx-auto mt-3 w-full max-w-7xl 2xl:max-w-[1440px] px-3 sm:px-5">
          <div className="rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900 shadow-xs">
            Notice: {platformSettings.maintenanceMessage || "Campus ordering is temporarily paused by administration."}
          </div>
        </div>
      )}

      {reorderNotice && (
        <div className="mx-auto mt-3 w-full max-w-7xl 2xl:max-w-[1440px] px-3 sm:px-5">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs font-bold text-sky-900 shadow-xs">
            <span>{reorderNotice}</span>
            <button
              type="button"
              onClick={() => setReorderNotice(null)}
              className="shrink-0 rounded-lg px-2 py-0.5 text-sky-700 hover:bg-sky-100 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* 2. After Login -> Choose Your Canteen (NO Menu yet) */}
      {(step === "branches" ||
        (step === "menu" && !selectedBranch) ||
        (step === "payment" && (!selectedBranch || cart.length === 0)) ||
        (step === "coupon" && !confirmedOrder)) && (
        <div className="w-full flex-1">
          <BranchSelector
            branches={branches}
            selectedBranchId={selectedBranch?.id}
            onSelectBranch={handleSelectBranch}
            onViewReviews={(branch) =>
              handleOpenReviewsModal({
                type: "BRANCH",
                id: branch.id,
                title: branch.name,
                subtitle: branch.location,
                currentRating: branch.rating,
              })
            }
          />
        </div>
      )}

      {/* 3. After Selecting Canteen -> Show Menu */}
      {step === "menu" && selectedBranch && (
        <main
          className={`mx-auto w-full flex-1 max-w-7xl 2xl:max-w-[1440px] px-3 py-3 sm:px-5 sm:py-4 ${
            showFloatingCartBar ? "pb-20 sm:pb-20" : "pb-4 sm:pb-5"
          }`}
        >
          <div className="mb-4 rounded-2xl border border-slate-200/80 bg-white p-3.5 sm:p-4 shadow-xs">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-3">
                {selectedBranch.image && (
                  <img
                    src={selectedBranch.image}
                    alt={selectedBranch.name}
                    className="hidden sm:block h-14 w-18 shrink-0 rounded-xl object-cover border border-slate-200"
                  />
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-lg sm:text-xl font-extrabold text-[#141728]">
                      {selectedBranch.name}
                    </h1>
                    <Badge variant="success">Open Now</Badge>
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenReviewsModal({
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

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1 sm:w-60 md:hidden">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search dosa, biryani, chai..."
                    className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#F96D2F] focus:bg-white"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setVegOnly((v) => !v)}
                  className={`inline-flex h-9 sm:h-10 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer ${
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

            <div className="mt-3 border-t border-slate-100 pt-2.5">
              <CategoryFilter
                categories={categories}
                activeCategory={activeCategory}
                onSelectCategory={setActiveCategory}
              />
            </div>
          </div>

          {loadingMenu ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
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
                handleOpenReviewsModal({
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

      {step === "payment" && selectedBranch && cart.length > 0 && (
        <PaymentView
          branchId={selectedBranch.id}
          branchName={selectedBranch.name}
          items={cart}
          walletBalance={user.walletBalance ?? 0}
          orderType={orderType}
          tableId={selectedTableId}
          gstPercent={selectedBranch.gstPercent ?? 5}
          packagingCharge={selectedBranch.packagingCharge ?? 0}
          allowUpiPayment={
            platformSettings.allowUpiPayment &&
            (selectedBranch.allowUpiPayment ?? true)
          }
          allowCashPayment={
            platformSettings.allowCashPayment &&
            (selectedBranch.allowCashPayment ?? true)
          }
          loading={placingOrder}
          error={paymentError}
          onPayNow={handlePayNow}
        />
      )}

      {step === "menu" && cartCount > 0 && !cartOpen && (
        <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-3 left-3 sm:right-4 sm:left-4 z-40 mx-auto max-w-xl">
          <button
            type="button"
            onClick={handleOpenCart}
            className="flex w-full items-center justify-between gap-3 rounded-2xl bg-[#141728] px-4 py-3 sm:px-5 sm:py-3.5 text-white shadow-2xl ring-1 ring-white/15 transition hover:bg-[#1B1F36] cursor-pointer"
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
        onClose={handleCloseCart}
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
          replaceCxHistory(
            {
              cxStep: "menu",
              branchId: selectedBranch?.id ?? null,
              cartOpen: false,
            },
            buildStepUrl("menu", selectedBranch)
          );
          pushCxHistory(
            { cxStep: "payment", branchId: selectedBranch?.id ?? null },
            buildStepUrl("payment", selectedBranch)
          );
          window.scrollTo(0, 0);
        }}
      />

      <MyOrdersModal
        open={myOrdersOpen}
        onClose={handleCloseMyOrders}
        orders={myOrders}
        onOrdersChange={setMyOrders}
        onSelectCoupon={(order) => {
          setConfirmedOrder(order);
          setMyOrdersOpen(false);
          setStep("coupon");
          replaceCxHistory({
            cxStep: step,
            branchId: selectedBranch?.id ?? null,
            myOrdersOpen: false,
          });
          pushCxHistory(
            {
              cxStep: "coupon",
              branchId: selectedBranch?.id ?? null,
              couponOrderNumber: order.orderNumber,
            },
            buildStepUrl("coupon", selectedBranch, order.orderNumber)
          );
        }}
        onRateOrder={(order) => {
          setMyOrdersOpen(false);
          setReviewOrderTarget(order);
          replaceCxHistory({
            cxStep: step,
            branchId: selectedBranch?.id ?? null,
            myOrdersOpen: false,
            reviewOrderId: order.id,
          });
        }}
        onReorder={handleReorder}
      />

      <OrderReviewModal
        open={Boolean(reviewOrderTarget)}
        order={reviewOrderTarget}
        onClose={handleCloseReviewOrder}
        onSubmitted={(res) => {
          if (reviewOrderTarget) {
            handleReviewSubmitted(reviewOrderTarget.id, res);
          }
        }}
      />

      <ReviewsSheetModal
        target={reviewsModalTarget}
        onClose={handleCloseReviewsModal}
      />

      <div className="mt-auto">
        <AppFooter compact />
      </div>
    </div>
  );
}
