"use client";

import React from "react";
import { Card } from "@/components/ui/Card";
import { OrderDTO, OrderStatus as OrderStatusType } from "@/types/order";
import { OrderStatus } from "./OrderStatus";

interface OrderTableProps {
  orders: OrderDTO[];
  onStatusChange?: (orderId: string, status: OrderStatusType) => void;
}

export function OrderTable({ orders, onStatusChange }: OrderTableProps) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Order</th>
              <th className="px-4 py-3">Branch</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Items</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orders.map((order) => (
              <tr key={order.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 font-mono text-xs font-extrabold text-[#141728]">
                  {order.orderNumber}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {order.branch?.name || "Main"}
                </td>
                <td className="px-4 py-3 text-xs font-semibold text-[#141728]">
                  {order.customer?.name || "Guest"}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {order.items
                    .map((i) => `${i.menuItem?.name || "Item"} × ${i.quantity}`)
                    .join(", ")}
                </td>
                <td className="px-4 py-3 text-xs font-medium text-slate-600">
                  {order.paymentMethod || "—"} ({order.paymentStatus})
                </td>
                <td className="px-4 py-3 text-sm font-extrabold text-[#F96D2F]">
                  ₹{order.totalAmount}
                </td>
                <td className="px-4 py-3">
                  {onStatusChange ? (
                    <select
                      value={order.status}
                      onChange={(e) =>
                        onStatusChange(
                          order.id,
                          e.target.value as OrderStatusType
                        )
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
                  ) : (
                    <OrderStatus status={order.status} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
