import React from "react";
import { Card } from "@/components/ui/Card";
import { OrderStatus } from "@/components/orders/OrderStatus";
import { formatOrderDateTime } from "@/lib/istTime";
import { OrderDTO } from "@/types/order";

export function RecentOrders({
  orders,
  branchName,
}: {
  orders: OrderDTO[];
  branchName?: string | null;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="text-base font-extrabold text-[#141728]">
          Recent Orders
        </h2>
        <p className="text-xs text-slate-500">
          {branchName
            ? `Latest orders placed at ${branchName}`
            : "Latest pre-orders across campus canteen branches"}
        </p>
      </div>
      <div className="divide-y divide-slate-100">
        {orders.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">
            No orders yet.
          </p>
        ) : (
          orders.map((order) => (
            <div
              key={order.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 px-4 sm:px-5 py-3.5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-extrabold text-[#141728]">
                    {order.orderNumber}
                  </span>
                  <span className="text-xs text-slate-400">•</span>
                  <span className="truncate text-xs font-medium text-slate-600">
                    {order.customer?.name || "Walk-in"}
                  </span>
                  <span className="text-xs text-slate-300">•</span>
                  <span className="text-[11px] text-slate-400">
                    {formatOrderDateTime(order.createdAt)}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {order.branch?.name || "Main Canteen"} —{" "}
                  {order.items
                    .map((i) => `${i.menuItem?.name || "Item"} × ${i.quantity}`)
                    .join(", ")}
                </p>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <OrderStatus status={order.status} />
                <span className="text-sm font-extrabold text-[#F96D2F]">
                  ₹{order.totalAmount}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </Card>
  );
}
