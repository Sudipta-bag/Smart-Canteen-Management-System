"use client";

import React from "react";
import { CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { OrderDTO, OrderStatus as OrderStatusType } from "@/types/order";
import { formatOrderDate, formatOrderTime } from "@/lib/istTime";
import { OrderStatus } from "./OrderStatus";

interface OrderTableProps {
  orders: OrderDTO[];
  hideBranchColumn?: boolean;
  settlingId?: string | null;
  onStatusChange?: (orderId: string, status: OrderStatusType) => void;
  onCollectCash?: (orderId: string) => void;
}

export function OrderTable({
  orders,
  hideBranchColumn = false,
  settlingId,
  onStatusChange,
  onCollectCash,
}: OrderTableProps) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Order &amp; Time</th>
              {!hideBranchColumn && <th className="px-4 py-3">Branch</th>}
              <th className="px-4 py-3">Customer &amp; Type</th>
              <th className="px-4 py-3">Items</th>
              <th className="px-4 py-3">Payment</th>
              <th className="px-4 py-3">Total</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {orders.map((order) => {
              const paymentLabel = order.paymentTransaction?.upiApp
                ? `${order.paymentTransaction.upiApp} UPI`
                : order.paymentMethod || "—";

              return (
                <tr key={order.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs font-extrabold text-[#141728]">
                      {order.orderNumber}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500">
                      {formatOrderDate(order.createdAt)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {formatOrderTime(order.createdAt)} IST
                    </p>
                  </td>
                  {!hideBranchColumn && (
                    <td className="px-4 py-3 text-xs font-medium text-slate-600">
                      {order.branch?.name || "Main"}
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <p className="text-xs font-semibold text-[#141728]">
                      {order.customer?.name || "Guest"}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {order.orderType === "DINE_IN"
                        ? order.table?.label || "Dine-In"
                        : "Counter Pickup"}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 max-w-xs">
                    <p className="truncate">
                      {order.items
                        .map((i) => `${i.menuItem?.name || "Item"} × ${i.quantity}`)
                        .join(", ")}
                    </p>
                    {order.couponToken && (
                      <p className="font-mono text-[10px] text-slate-400">
                        Pass: {order.couponToken}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#141728]">
                        {paymentLabel}
                      </span>
                      <Badge
                        variant={
                          order.paymentStatus === "PAID"
                            ? "success"
                            : order.paymentStatus === "REFUNDED"
                            ? "info"
                            : "warning"
                        }
                      >
                        {order.paymentStatus}
                      </Badge>
                      {onCollectCash &&
                        order.paymentStatus === "UNPAID" &&
                        order.status !== "CANCELLED" && (
                          <Button
                            size="sm"
                            variant="outline"
                            isLoading={settlingId === order.id}
                            onClick={() => onCollectCash(order.id)}
                            className="h-7 px-2 text-[11px]"
                          >
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            <span>Collect Cash</span>
                          </Button>
                        )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm font-extrabold text-[#F96D2F]">
                    ₹{order.totalAmount}
                  </td>
                  <td className="px-4 py-3 min-w-[140px]">
                    {onStatusChange ? (
                      <Select
                        value={order.status}
                        onChange={(e) =>
                          onStatusChange(
                            order.id,
                            e.target.value as OrderStatusType
                          )
                        }
                        className="h-8 rounded-lg px-2 text-xs font-semibold"
                      >
                        <option value="PENDING">PENDING</option>
                        <option value="PREPARING">PREPARING</option>
                        <option value="READY">READY</option>
                        <option value="SERVED">SERVED</option>
                        <option value="COMPLETED">COMPLETED</option>
                        <option value="CANCELLED">CANCELLED</option>
                      </Select>
                    ) : (
                      <OrderStatus status={order.status} />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
