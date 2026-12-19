import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computeBranchStatus } from "@/lib/istTime";

export const dynamic = "force-dynamic";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function getIstDateKey(date: Date): string {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const d = String(ist.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function istDayStartUtc(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0) - IST_OFFSET_MS);
}

function istDayEndUtc(dateKey: string): Date {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999) - IST_OFFSET_MS);
}

function resolveDateRange(
  range: string,
  fromParam: string | null,
  toParam: string | null
): { start: Date | null; end: Date | null; label: string; from: string; to: string } {
  const todayKey = getIstDateKey(new Date());

  if (
    range === "custom" &&
    fromParam &&
    toParam &&
    DATE_REGEX.test(fromParam) &&
    DATE_REGEX.test(toParam)
  ) {
    const startKey = fromParam <= toParam ? fromParam : toParam;
    const endKey = fromParam <= toParam ? toParam : fromParam;
    return {
      start: istDayStartUtc(startKey),
      end: istDayEndUtc(endKey),
      label: `${startKey} to ${endKey}`,
      from: startKey,
      to: endKey,
    };
  }

  if (range === "today") {
    return {
      start: istDayStartUtc(todayKey),
      end: istDayEndUtc(todayKey),
      label: `Today (${todayKey})`,
      from: todayKey,
      to: todayKey,
    };
  }

  if (range === "7d") {
    const startKey = getIstDateKey(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000));
    return {
      start: istDayStartUtc(startKey),
      end: istDayEndUtc(todayKey),
      label: "Last 7 Days",
      from: startKey,
      to: todayKey,
    };
  }

  if (range === "30d") {
    const startKey = getIstDateKey(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000));
    return {
      start: istDayStartUtc(startKey),
      end: istDayEndUtc(todayKey),
      label: "Last 30 Days",
      from: startKey,
      to: todayKey,
    };
  }

  if (range === "month") {
    const monthStartKey = `${todayKey.slice(0, 7)}-01`;
    return {
      start: istDayStartUtc(monthStartKey),
      end: istDayEndUtc(todayKey),
      label: "This Month",
      from: monthStartKey,
      to: todayKey,
    };
  }

  return {
    start: null,
    end: null,
    label: "All Time",
    from: "",
    to: "",
  };
}

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatIstDateTime(date: Date): string {
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (
      !session ||
      (session.role !== "ADMIN" && session.role !== "CANTEEN_MANAGER")
    ) {
      return NextResponse.json(
        { error: "Only Admins and Canteen Managers can access reports." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const requestedBranchId = searchParams.get("branchId")?.trim() || undefined;
    const range = searchParams.get("range")?.trim() || "30d";
    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");
    const format = searchParams.get("format")?.trim() || "json";

    let scopedBranchId: string | undefined = requestedBranchId;
    if (session.role === "CANTEEN_MANAGER") {
      if (!session.branchId) {
        return NextResponse.json(
          { error: "Manager account is not assigned to any canteen." },
          { status: 403 }
        );
      }
      if (requestedBranchId && requestedBranchId !== session.branchId) {
        return NextResponse.json(
          { error: "You can only access reports for your own canteen." },
          { status: 403 }
        );
      }
      scopedBranchId = session.branchId;
    }

    const dateRange = resolveDateRange(range, fromParam, toParam);
    const createdAtFilter =
      dateRange.start && dateRange.end
        ? { gte: dateRange.start, lte: dateRange.end }
        : undefined;

    const [orders, branches, menuItems] = await Promise.all([
      prisma.order.findMany({
        where: {
          ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
          ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
        },
        orderBy: { createdAt: "desc" },
        include: {
          branch: { select: { id: true, name: true } },
          customer: { select: { id: true, name: true, studentOrStaffId: true } },
          paymentTransaction: {
            select: {
              gatewayOrderId: true,
              transactionRef: true,
              method: true,
              upiApp: true,
              status: true,
            },
          },
          items: {
            include: {
              menuItem: { select: { id: true, name: true, category: true } },
            },
          },
        },
      }),
      prisma.branch.findMany({
        where:
          session.role === "CANTEEN_MANAGER" && scopedBranchId
            ? { id: scopedBranchId }
            : undefined,
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          isOpen: true,
          openTime: true,
          closeTime: true,
          openHours: true,
          _count: {
            select: {
              menuItems: { where: { isArchived: false } },
            },
          },
        },
      }),
      prisma.menuItem.findMany({
        where: {
          isArchived: false,
          ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
        },
        select: { id: true, isAvailable: true },
      }),
    ]);

    let paidRevenue = 0;
    let pendingAmount = 0;
    let grossOrderValue = 0;
    let gstCollected = 0;
    let paidOrdersCount = 0;
    let completedOrders = 0;
    let activeOrders = 0;
    let cancelledOrders = 0;

    let upiPaidCount = 0;
    let upiPaidAmount = 0;
    let cashPaidCount = 0;
    let cashPaidAmount = 0;
    let cashDueCount = 0;
    let cashDueAmount = 0;

    let takeawayCount = 0;
    let takeawayAmount = 0;
    let dineInCount = 0;
    let dineInAmount = 0;

    const upiAppMap = new Map<
      string,
      { app: string; count: number; amount: number }
    >();
    const dishMap = new Map<
      string,
      { id: string; name: string; category: string; ordersCount: number; revenue: number }
    >();
    const dailyMap = new Map<
      string,
      { date: string; orders: number; paidRevenue: number; pendingAmount: number }
    >();
    const branchStatsMap = new Map<
      string,
      { orders: number; paidRevenue: number; pendingAmount: number }
    >();

    for (const order of orders) {
      if (order.status === "CANCELLED") {
        cancelledOrders += 1;
        continue;
      }

      if (order.status === "COMPLETED") completedOrders += 1;
      else activeOrders += 1;

      grossOrderValue += order.totalAmount;

      if (order.paymentStatus === "PAID") {
        paidRevenue += order.totalAmount;
        gstCollected += order.tax;
        paidOrdersCount += 1;
      } else if (order.paymentStatus === "UNPAID") {
        pendingAmount += order.totalAmount;
      }

      if (order.paymentMethod === "UPI") {
        if (order.paymentStatus === "PAID") {
          upiPaidCount += 1;
          upiPaidAmount += order.totalAmount;
          const appName = order.paymentTransaction?.upiApp || "UPI";
          const curApp = upiAppMap.get(appName) ?? {
            app: appName,
            count: 0,
            amount: 0,
          };
          curApp.count += 1;
          curApp.amount += order.totalAmount;
          upiAppMap.set(appName, curApp);
        }
      } else if (order.paymentMethod === "CASH") {
        if (order.paymentStatus === "PAID") {
          cashPaidCount += 1;
          cashPaidAmount += order.totalAmount;
        } else {
          cashDueCount += 1;
          cashDueAmount += order.totalAmount;
        }
      }

      if (order.orderType === "DINE_IN") {
        dineInCount += 1;
        dineInAmount += order.totalAmount;
      } else {
        takeawayCount += 1;
        takeawayAmount += order.totalAmount;
      }

      const dayKey = getIstDateKey(order.createdAt);
      const dayEntry = dailyMap.get(dayKey) ?? {
        date: dayKey,
        orders: 0,
        paidRevenue: 0,
        pendingAmount: 0,
      };
      dayEntry.orders += 1;
      if (order.paymentStatus === "PAID") dayEntry.paidRevenue += order.totalAmount;
      else if (order.paymentStatus === "UNPAID") dayEntry.pendingAmount += order.totalAmount;
      dailyMap.set(dayKey, dayEntry);

      if (order.branchId) {
        const bAgg = branchStatsMap.get(order.branchId) ?? {
          orders: 0,
          paidRevenue: 0,
          pendingAmount: 0,
        };
        bAgg.orders += 1;
        if (order.paymentStatus === "PAID") bAgg.paidRevenue += order.totalAmount;
        else if (order.paymentStatus === "UNPAID") bAgg.pendingAmount += order.totalAmount;
        branchStatsMap.set(order.branchId, bAgg);
      }

      for (const line of order.items) {
        const curDish = dishMap.get(line.menuItemId) ?? {
          id: line.menuItemId,
          name: line.menuItem?.name || "Item",
          category: line.menuItem?.category || "Menu",
          ordersCount: 0,
          revenue: 0,
        };
        curDish.ordersCount += line.quantity;
        curDish.revenue += line.totalPrice;
        dishMap.set(line.menuItemId, curDish);
      }
    }

    const nonCancelledOrders = orders.length - cancelledOrders;
    const avgOrderValue =
      paidOrdersCount > 0
        ? Math.round(paidRevenue / paidOrdersCount)
        : nonCancelledOrders > 0
        ? Math.round(grossOrderValue / nonCancelledOrders)
        : 0;

    const popularItems = Array.from(dishMap.values())
      .sort((a, b) => b.ordersCount - a.ordersCount || b.revenue - a.revenue)
      .slice(0, 10);

    const dailyTrend = Array.from(dailyMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    const upiAppsBreakdown = Array.from(upiAppMap.values()).sort(
      (a, b) => b.amount - a.amount || b.count - a.count
    );

    const branchBreakdown = branches.map((b) => {
      const agg = branchStatsMap.get(b.id) ?? {
        orders: 0,
        paidRevenue: 0,
        pendingAmount: 0,
      };
      return {
        id: b.id,
        name: b.name,
        isOpen: computeBranchStatus(b).isOpen,
        orders: agg.orders,
        paidRevenue: Math.round(agg.paidRevenue),
        pendingAmount: Math.round(agg.pendingAmount),
        _count: {
          orders: agg.orders,
          menuItems: b._count.menuItems,
        },
      };
    });

    const reportOrders = orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      createdAt: o.createdAt.toISOString(),
      createdAtIst: formatIstDateTime(o.createdAt),
      branchId: o.branchId,
      branchName: o.branch?.name || "Campus Canteen",
      customerName: o.customer?.name || "Walk-in",
      customerCode: o.customer?.studentOrStaffId || "",
      orderType: o.orderType,
      status: o.status,
      paymentMethod: o.paymentMethod || "UPI",
      paymentStatus: o.paymentStatus,
      upiApp: o.paymentTransaction?.upiApp || null,
      transactionRef: o.paymentTransaction?.transactionRef || null,
      subtotal: o.subtotal,
      tax: o.tax,
      totalAmount: o.totalAmount,
      itemsSummary: o.items
        .map((i) => `${i.menuItem?.name || "Item"} x ${i.quantity}`)
        .join("; "),
    }));

    const selectedBranchObj = scopedBranchId
      ? branches.find((b) => b.id === scopedBranchId)
      : null;

    if (format === "csv") {
      const scopeLabel = selectedBranchObj
        ? selectedBranchObj.name
        : "All Campus Canteens";
      const lines: string[] = [
        [
          "CanteenX Sales & Analytics Report",
          scopeLabel,
          `Range: ${dateRange.label}`,
          `Generated: ${formatIstDateTime(new Date())} IST`,
        ]
          .map(csvCell)
          .join(","),
        "",
        "SUMMARY METRICS",
        ["Paid Revenue (INR)", Math.round(paidRevenue)].map(csvCell).join(","),
        ["Pending Cash Due (INR)", Math.round(pendingAmount)].map(csvCell).join(","),
        ["Gross Order Value (INR)", Math.round(grossOrderValue)].map(csvCell).join(","),
        ["GST Collected (INR)", Math.round(gstCollected)].map(csvCell).join(","),
        ["Valid Orders", nonCancelledOrders].map(csvCell).join(","),
        ["Completed Orders", completedOrders].map(csvCell).join(","),
        ["Active Orders", activeOrders].map(csvCell).join(","),
        ["Cancelled Orders", cancelledOrders].map(csvCell).join(","),
        ["Avg Order Value (INR)", avgOrderValue].map(csvCell).join(","),
        "",
        "ORDER LEDGER",
        [
          "Order Number",
          "Date & Time (IST)",
          "Canteen",
          "Customer",
          "Student/Staff ID",
          "Type",
          "Items",
          "Subtotal (INR)",
          "Tax/GST (INR)",
          "Total (INR)",
          "Payment Mode",
          "UPI App",
          "Transaction Ref",
          "Payment Status",
          "Order Status",
        ]
          .map(csvCell)
          .join(","),
        ...reportOrders.map((o) =>
          [
            o.orderNumber,
            o.createdAtIst,
            o.branchName,
            o.customerName,
            o.customerCode,
            o.orderType,
            o.itemsSummary,
            o.subtotal,
            o.tax,
            o.totalAmount,
            o.paymentMethod,
            o.upiApp || "",
            o.transactionRef || "",
            o.paymentStatus,
            o.status,
          ]
            .map(csvCell)
            .join(",")
        ),
        "",
        "TOP SELLING DISHES",
        ["Dish", "Category", "Quantity Sold", "Item Revenue (INR)"]
          .map(csvCell)
          .join(","),
        ...popularItems.map((d) =>
          [d.name, d.category, d.ordersCount, d.revenue].map(csvCell).join(",")
        ),
      ];

      const slug = (selectedBranchObj?.name || "all-canteens")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const filename = `canteenx-report-${slug}-${getIstDateKey(new Date())}.csv`;
      const csvBody = `\uFEFF${lines.join("\r\n")}`;

      return new NextResponse(csvBody, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return NextResponse.json({
      scope: {
        role: session.role,
        branchId: scopedBranchId || null,
        branchName: selectedBranchObj?.name || "All Campus Canteens",
        range,
        rangeLabel: dateRange.label,
        from: dateRange.from,
        to: dateRange.to,
      },
      summary: {
        paidRevenue: Math.round(paidRevenue),
        pendingAmount: Math.round(pendingAmount),
        grossOrderValue: Math.round(grossOrderValue),
        gstCollected: Math.round(gstCollected),
        totalOrders: nonCancelledOrders,
        completedOrders,
        activeOrders,
        cancelledOrders,
        avgOrderValue,
        availableMenuCount: menuItems.filter((m) => m.isAvailable).length,
        totalMenuCount: menuItems.length,
      },
      paymentBreakdown: {
        upiPaidCount,
        upiPaidAmount: Math.round(upiPaidAmount),
        cashPaidCount,
        cashPaidAmount: Math.round(cashPaidAmount),
        cashDueCount,
        cashDueAmount: Math.round(cashDueAmount),
        upiApps: upiAppsBreakdown,
      },
      orderTypeBreakdown: {
        takeawayCount,
        takeawayAmount: Math.round(takeawayAmount),
        dineInCount,
        dineInAmount: Math.round(dineInAmount),
      },
      dailyTrend,
      popularItems,
      branchBreakdown,
      branches: branches.map((b) => ({ id: b.id, name: b.name })),
      orders: reportOrders,
    });
  } catch (error) {
    console.error("GET /api/reports error:", error);
    return NextResponse.json(
      { error: "Failed to generate canteen report." },
      { status: 500 }
    );
  }
}
