import React from "react";
import { Badge } from "@/components/ui/Badge";
import { OrderStatus as OrderStatusType } from "@/types/order";

export function OrderStatus({ status }: { status: OrderStatusType }) {
  const variantMap: Record<
    OrderStatusType,
    "default" | "success" | "warning" | "danger" | "orange" | "info"
  > = {
    PENDING: "warning",
    PREPARING: "orange",
    READY: "info",
    SERVED: "success",
    COMPLETED: "success",
    CANCELLED: "danger",
  };

  return <Badge variant={variantMap[status] ?? "default"}>{status}</Badge>;
}
