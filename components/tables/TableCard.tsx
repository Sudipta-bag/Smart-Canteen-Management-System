"use client";

import React, { useState } from "react";
import { Check, Pencil, Sparkles, Trash2, Users, Utensils } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/Select";
import { TableDTO, TableStatus } from "@/types/table";

interface TableCardProps {
  table: TableDTO;
  busy?: boolean;
  onStatusChange?: (id: string, status: TableStatus) => void;
  onEdit?: (table: TableDTO) => void;
  onDelete?: (id: string) => void;
}

export function TableCard({
  table,
  busy = false,
  onStatusChange,
  onEdit,
  onDelete,
}: TableCardProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const badgeVariant: Record<
    TableStatus,
    "success" | "orange" | "info" | "warning"
  > = {
    AVAILABLE: "success",
    OCCUPIED: "orange",
    RESERVED: "info",
    CLEANING: "warning",
  };

  const accentBorder: Record<TableStatus, string> = {
    AVAILABLE: "border-emerald-200/80",
    OCCUPIED: "border-orange-200",
    RESERVED: "border-sky-200",
    CLEANING: "border-amber-200",
  };

  const activeOrder = table.activeOrder;

  return (
    <Card
      className={`flex flex-col justify-between p-4 transition hover:shadow-md ${accentBorder[table.status]}`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg bg-slate-100 px-1.5 text-[11px] font-extrabold text-[#141728]">
                #{table.tableNumber}
              </span>
              <h3 className="truncate text-base font-extrabold text-[#141728]">
                {table.label || `Table ${table.tableNumber}`}
              </h3>
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {table.location || "Main Hall"}
            </p>
          </div>
          <Badge variant={badgeVariant[table.status]}>{table.status}</Badge>
        </div>

        {activeOrder && (
          <div className="mt-3 rounded-xl border border-orange-200/80 bg-orange-50/70 px-3 py-2 text-[11px]">
            <div className="flex items-center justify-between gap-2 font-bold text-[#141728]">
              <span className="inline-flex items-center gap-1.5 truncate">
                <Utensils className="h-3 w-3 shrink-0 text-[#F96D2F]" />
                {activeOrder.orderNumber}
                {activeOrder.couponToken ? ` (${activeOrder.couponToken})` : ""}
              </span>
              <span className="shrink-0 text-[#F96D2F]">
                ₹{activeOrder.totalAmount}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between gap-2 text-slate-600">
              <span className="truncate">{activeOrder.customerName}</span>
              <span className="shrink-0 font-semibold">
                {activeOrder.status} •{" "}
                <span
                  className={
                    activeOrder.paymentStatus === "PAID"
                      ? "text-emerald-700"
                      : "text-amber-700"
                  }
                >
                  {activeOrder.paymentStatus}
                </span>
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
          <Users className="h-3.5 w-3.5 text-slate-400" />
          {table.capacity} {table.capacity === 1 ? "seat" : "seats"}
        </span>

        <div className="flex items-center gap-1.5">
          {onStatusChange && table.status !== "AVAILABLE" && !activeOrder && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onStatusChange(table.id, "AVAILABLE")}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-50"
              title="Mark table available"
            >
              <Sparkles className="h-3 w-3" />
              <span>Free</span>
            </button>
          )}

          {onStatusChange && (
            <div className="w-[126px]">
              <Select
                value={table.status}
                disabled={busy}
                onChange={(e) =>
                  onStatusChange(table.id, e.target.value as TableStatus)
                }
                className="h-8 rounded-lg px-2.5 text-xs"
              >
                <option value="AVAILABLE">AVAILABLE</option>
                <option value="OCCUPIED">OCCUPIED</option>
                <option value="RESERVED">RESERVED</option>
                <option value="CLEANING">CLEANING</option>
              </Select>
            </div>
          )}

          {onEdit && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onEdit(table)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-[#141728] disabled:opacity-50"
              title="Edit table"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}

          {onDelete &&
            (confirmingDelete ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setConfirmingDelete(false);
                    onDelete(table.id);
                  }}
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg bg-rose-600 px-2 text-[11px] font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                  title="Confirm remove"
                >
                  <Check className="h-3 w-3" />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="h-7 cursor-pointer rounded-lg border border-slate-200 px-2 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy || Boolean(activeOrder)}
                onClick={() => setConfirmingDelete(true)}
                className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40"
                title={
                  activeOrder
                    ? `Active order ${activeOrder.orderNumber} assigned — complete or cancel it first`
                    : "Delete table"
                }
              >
                <Trash2 className="h-4 w-4" />
              </button>
            ))}
        </div>
      </div>
    </Card>
  );
}
