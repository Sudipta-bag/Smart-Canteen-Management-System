"use client";

import React from "react";
import { TableDTO, TableStatus } from "@/types/table";
import { TableCard } from "./TableCard";

export function TableGrid({
  tables,
  busyTableId,
  onStatusChange,
  onEdit,
  onDelete,
}: {
  tables: TableDTO[];
  busyTableId?: string | null;
  onStatusChange?: (id: string, status: TableStatus) => void;
  onEdit?: (table: TableDTO) => void;
  onDelete?: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tables.map((table) => (
        <TableCard
          key={table.id}
          table={table}
          busy={busyTableId === table.id}
          onStatusChange={onStatusChange}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
