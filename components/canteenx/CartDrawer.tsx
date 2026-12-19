"use client";

import React from "react";
import {
  ArrowRight,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { CartItem } from "@/types/menu";
import { TableDTO } from "@/types/table";
import { DishIllustration, VegIndicator } from "@/components/menu/FoodArtwork";

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  items: CartItem[];
  branchName: string;
  acceptDineIn?: boolean;
  acceptTakeaway?: boolean;
  gstPercent?: number;
  packagingCharge?: number;
  orderType: "TAKEAWAY" | "DINE_IN";
  onOrderTypeChange: (type: "TAKEAWAY" | "DINE_IN") => void;
  tables: TableDTO[];
  selectedTableId: string;
  onSelectTableId: (id: string) => void;
  notes: string;
  onNotesChange: (notes: string) => void;
  onIncrement: (menuItemId: string) => void;
  onDecrement: (menuItemId: string) => void;
  onRemove: (menuItemId: string) => void;
  onProceedToPayment: () => void;
}

export function CartDrawer({
  open,
  onClose,
  items,
  branchName,
  acceptDineIn = true,
  acceptTakeaway = true,
  gstPercent = 5,
  packagingCharge = 0,
  orderType,
  onOrderTypeChange,
  tables,
  selectedTableId,
  onSelectTableId,
  notes,
  onNotesChange,
  onIncrement,
  onDecrement,
  onRemove,
  onProceedToPayment,
}: CartDrawerProps) {
  if (!open) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + item.menuItem.price * item.quantity,
    0
  );
  const gst = Math.round((subtotal * gstPercent) / 100);
  const packaging = orderType === "TAKEAWAY" ? Math.round(Math.max(0, packagingCharge)) : 0;
  const total = subtotal + gst + packaging;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50">
      {/* Backdrop click closes */}
      <div className="flex-1" onClick={onClose} />

      <aside className="flex h-dvh w-full max-w-md flex-col bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-4 sm:px-5 py-3.5 sm:py-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#141728]">
              <ShoppingBag className="h-5 w-5 text-[#F96D2F]" />
              <span>Your Cart</span>
            </h2>
            <p className="text-xs text-slate-500">{branchName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
            aria-label="Close cart"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-3.5 sm:py-4">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center text-center py-12">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FFF1EA] text-[#F96D2F]">
                <Utensils className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-[#141728]">
                Your cart is empty
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-500">
                Add delicious dishes from the menu to place a pre-order and skip
                the counter queue.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {items.map(({ menuItem, quantity }) => (
                <div
                  key={menuItem.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {menuItem.image ? (
                      <img
                        src={menuItem.image}
                        alt={menuItem.name}
                        className="h-12 w-12 shrink-0 rounded-xl border border-slate-200/80 object-cover"
                      />
                    ) : (
                      <div className="scale-75 -m-2 shrink-0">
                        <DishIllustration iconKey={menuItem.iconKey} />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <VegIndicator isVeg={menuItem.isVeg} />
                        <p className="truncate text-sm font-bold text-[#141728]">
                          {menuItem.name}
                        </p>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        ₹{menuItem.price} × {quantity}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                      <button
                        type="button"
                        onClick={() => onDecrement(menuItem.id)}
                        className="flex h-7 w-7 items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
                        aria-label="Decrease"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="min-w-[1.5rem] text-center text-xs font-extrabold text-[#141728]">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onIncrement(menuItem.id)}
                        className="flex h-7 w-7 items-center justify-center text-[#F96D2F] hover:bg-[#FFF1EA] cursor-pointer"
                        aria-label="Increase"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>

                    <span className="min-w-[2.75rem] text-right text-sm font-extrabold text-[#F96D2F]">
                      ₹{menuItem.price * quantity}
                    </span>

                    <button
                      type="button"
                      onClick={() => onRemove(menuItem.id)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}

              {/* Order Type & Table Selector */}
              <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Order Preference
                </p>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    disabled={!acceptTakeaway}
                    onClick={() => onOrderTypeChange("TAKEAWAY")}
                    className={`rounded-lg py-2 text-xs font-bold transition ${
                      !acceptTakeaway
                        ? "cursor-not-allowed opacity-45 text-slate-400"
                        : orderType === "TAKEAWAY"
                        ? "cursor-pointer bg-white text-[#141728] shadow-xs"
                        : "cursor-pointer text-slate-500"
                    }`}
                  >
                    Counter Pickup
                  </button>
                  <button
                    type="button"
                    disabled={!acceptDineIn}
                    onClick={() => onOrderTypeChange("DINE_IN")}
                    className={`rounded-lg py-2 text-xs font-bold transition ${
                      !acceptDineIn
                        ? "cursor-not-allowed opacity-45 text-slate-400"
                        : orderType === "DINE_IN"
                        ? "cursor-pointer bg-white text-[#141728] shadow-xs"
                        : "cursor-pointer text-slate-500"
                    }`}
                  >
                    Dine-In Table
                  </button>
                </div>

                {orderType === "DINE_IN" && (
                  <div className="space-y-1.5">
                    <Select
                      value={selectedTableId}
                      onChange={(e) => onSelectTableId(e.target.value)}
                      className="h-10 rounded-xl text-xs"
                    >
                      <option value="">
                        {tables.some((t) => t.status === "AVAILABLE")
                          ? `Select available table (${tables.filter((t) => t.status === "AVAILABLE").length} free — optional)`
                          : "No tables free right now (general dine-in queue)"}
                      </option>
                      {tables.map((t) => (
                        <option
                          key={t.id}
                          value={t.id}
                          disabled={t.status !== "AVAILABLE"}
                        >
                          {t.label || `Table ${t.tableNumber}`} ({t.capacity} seats)
                          {t.status !== "AVAILABLE" ? ` — ${t.status}` : ""}
                        </option>
                      ))}
                    </Select>
                    {selectedTableId && (
                      <p className="text-[11px] font-semibold text-emerald-600">
                        Table will be reserved automatically on payment confirmation.
                      </p>
                    )}
                  </div>
                )}

                <input
                  type="text"
                  value={notes}
                  onChange={(e) => onNotesChange(e.target.value)}
                  placeholder="Cooking instructions (e.g. less spicy, extra chutney)"
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs text-[#141728] placeholder:text-slate-400 outline-none focus:border-[#F96D2F]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Totals & Proceed to Payment */}
        {items.length > 0 && (
          <div className="border-t border-slate-200 bg-white px-4 sm:px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span className="font-semibold text-slate-700">₹{subtotal}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>GST ({gstPercent}%)</span>
                <span className="font-semibold text-slate-700">₹{gst}</span>
              </div>
              {packaging > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Packaging Charge</span>
                  <span className="font-semibold text-slate-700">₹{packaging}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-extrabold text-[#141728]">
                <span>Total</span>
                <span className="text-[#F96D2F]">₹{total}</span>
              </div>
            </div>

            <Button
              size="lg"
              onClick={onProceedToPayment}
              className="w-full"
            >
              <span>Proceed to Payment</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </aside>
    </div>
  );
}
