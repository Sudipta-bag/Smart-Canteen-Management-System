"use client";

import React from "react";
import { Card } from "@/components/ui/Card";
import { OrderDTO, OrderStatus as OrderStatusType } from "@/types/order";
import { OrderStatus } from "./OrderStatus";

interface OrderCardProps {
  order: OrderDTO;
  onStatusChange?: (orderId: string, status: OrderStatusType) => void;
}

export function OrderCard({ order, onStatusChange }: OrderCardProps) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-sm font-extrabold text-[#141728]">
            {order.orderNumber}
          </p>
          <p className="text-xs text-slate-500">
            {order.branch?.name || "Main Canteen"} •{" "}
            {order.customer?.name || "Guest"}
          </p>
        </div>
        <OrderStatus status={order.status} />
      </div>

      <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
        {order.items.map((item) => (
          <li key={item.id} className="flex justify-between">
            <span>
              {item.menuItem?.name || "Item"} × {item.quantity}
            </span>
            <span className="font-semibold text-[#141728]">
              ₹{item.totalPrice}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="text-sm font-extrabold text-[#F96D2F]">
          ₹{order.totalAmount}
        </span>
        {onStatusChange && (
          <select
            value={order.status}
            onChange={(e) =>
              onStatusChange(order.id, e.target.value as OrderStatusType)
            }
            className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-[#141728]"
          >
            <option value="PENDING">PENDING</option>
            <option value="PREPARING">PREPARING</option>
            <option value="READY">READY</option>
            <option value="SERVED">SERVED</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>
        )}
      </div>
    </Card>
  );
}
