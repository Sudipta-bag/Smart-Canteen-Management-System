"use client";

import React from "react";
import { CheckCircle2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { OrderDTO, OrderStatus as OrderStatusType } from "@/types/order";
import { formatOrderDateTime } from "@/lib/istTime";
import { OrderStatus } from "./OrderStatus";

interface OrderCardProps {
  order: OrderDTO;
  settlingId?: string | null;
  onStatusChange?: (orderId: string, status: OrderStatusType) => void;
  onCollectCash?: (orderId: string) => void;
}

export function OrderCard({
  order,
  settlingId,
  onStatusChange,
  onCollectCash,
}: OrderCardProps) {
  const paymentLabel = order.paymentTransaction?.upiApp
    ? `${order.paymentTransaction.upiApp} UPI`
    : order.paymentMethod || "—";

  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-sm font-extrabold text-[#141728]">
            {order.orderNumber}
          </p>
          <p className="text-[11px] font-medium text-slate-400">
            {formatOrderDateTime(order.createdAt)} IST
          </p>
          <p className="text-xs text-slate-500">
            {order.branch?.name || "Main Canteen"} •{" "}
            {order.customer?.name || "Guest"} •{" "}
            {order.orderType === "DINE_IN"
              ? order.table?.label || "Dine-In"
              : "Counter Pickup"}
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

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-extrabold text-[#F96D2F]">
            ₹{order.totalAmount}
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
            {paymentLabel} • {order.paymentStatus}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onCollectCash &&
            order.paymentStatus === "UNPAID" &&
            order.status !== "CANCELLED" && (
              <Button
                size="sm"
                variant="outline"
                isLoading={settlingId === order.id}
                onClick={() => onCollectCash(order.id)}
                className="h-8 px-2.5 text-xs"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Collect Cash</span>
              </Button>
            )}
          {onStatusChange && (
            <div className="w-36">
              <Select
                value={order.status}
                onChange={(e) =>
                  onStatusChange(order.id, e.target.value as OrderStatusType)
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
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
