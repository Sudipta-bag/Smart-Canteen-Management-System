"use client";

import React from "react";
import { TableDTO, TableStatus } from "@/types/table";
import { TableCard } from "./TableCard";

export function TableGrid({
  tables,
  onStatusChange,
  onDelete,
}: {
  tables: TableDTO[];
  onStatusChange?: (id: string, status: TableStatus) => void;
  onDelete?: (id: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tables.map((table) => (
        <TableCard
          key={table.id}
          table={table}
          onStatusChange={onStatusChange}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}
