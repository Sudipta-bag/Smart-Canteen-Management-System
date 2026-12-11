"use client";

import React from "react";
import { Trash2, Users } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { TableDTO, TableStatus } from "@/types/table";

interface TableCardProps {
  table: TableDTO;
  onStatusChange?: (id: string, status: TableStatus) => void;
  onDelete?: (id: string) => void;
}

export function TableCard({ table, onStatusChange, onDelete }: TableCardProps) {
  const badgeVariant: Record<
    TableStatus,
    "success" | "orange" | "info" | "warning"
  > = {
    AVAILABLE: "success",
    OCCUPIED: "orange",
    RESERVED: "info",
    CLEANING: "warning",
  };

  return (
    <Card className="p-4 transition hover:shadow-md">
      <div className="flex items-start justify-between">
        <div>
          <h3 className="text-base font-extrabold text-[#141728]">
            {table.label || `Table ${table.tableNumber}`}
          </h3>
          <p className="text-xs text-slate-500">
            {table.location || "Main Hall"}
          </p>
        </div>
        <Badge variant={badgeVariant[table.status]}>{table.status}</Badge>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
          <Users className="h-3.5 w-3.5 text-slate-400" />
          {table.capacity} seats
        </span>

        <div className="flex items-center gap-2">
          {onStatusChange && (
            <select
              value={table.status}
              onChange={(e) =>
                onStatusChange(table.id, e.target.value as TableStatus)
              }
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-[#141728]"
            >
              <option value="AVAILABLE">AVAILABLE</option>
              <option value="OCCUPIED">OCCUPIED</option>
              <option value="RESERVED">RESERVED</option>
              <option value="CLEANING">CLEANING</option>
            </select>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(table.id)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
              title="Delete table"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </Card>
  );
}
