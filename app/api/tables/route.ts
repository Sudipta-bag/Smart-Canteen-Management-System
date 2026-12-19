import { NextRequest, NextResponse } from "next/server";
import { TableStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getServerSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

const ALLOWED_STATUSES: TableStatus[] = [
  "AVAILABLE",
  "OCCUPIED",
  "RESERVED",
  "CLEANING",
];

const ACTIVE_ORDER_STATUSES = ["PENDING", "PREPARING", "READY", "SERVED"] as const;

function serializeTableWithActiveOrder(table: {
  id: string;
  tableNumber: number;
  label: string | null;
  capacity: number;
  status: TableStatus;
  location: string | null;
  branchId: string | null;
  orders?: Array<{
    id: string;
    orderNumber: string;
    couponToken: string | null;
    status: string;
    paymentStatus: string;
    totalAmount: number;
    createdAt: Date;
    customer: { name: string } | null;
  }>;
}) {
  const latest = table.orders?.[0] ?? null;
  return {
    id: table.id,
    tableNumber: table.tableNumber,
    label: table.label,
    capacity: table.capacity,
    status: table.status,
    location: table.location,
    branchId: table.branchId,
    activeOrder: latest
      ? {
          id: latest.id,
          orderNumber: latest.orderNumber,
          couponToken: latest.couponToken,
          status: latest.status,
          paymentStatus: latest.paymentStatus,
          totalAmount: latest.totalAmount,
          customerName: latest.customer?.name || "Customer",
          createdAt: latest.createdAt.toISOString(),
        }
      : null,
  };
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession();
    const { searchParams } = new URL(req.url);
    const requestedBranchId = searchParams.get("branchId") || undefined;

    if (session?.role === "ADMIN") {
      return NextResponse.json(
        { error: "Admins do not manage canteen tables." },
        { status: 403 }
      );
    }

    if (
      session?.role === "CANTEEN_MANAGER" ||
      session?.role === "CAFETERIA_STAFF"
    ) {
      if (!session.branchId) {
        return NextResponse.json(
          { error: "Staff account is not assigned to any canteen." },
          { status: 403 }
        );
      }
      if (requestedBranchId && requestedBranchId !== session.branchId) {
        return NextResponse.json(
          { error: "You can only access tables in your own canteen." },
          { status: 403 }
        );
      }

      const rows = await prisma.table.findMany({
        where: { branchId: session.branchId },
        orderBy: { tableNumber: "asc" },
        include: {
          orders: {
            where: { status: { in: [...ACTIVE_ORDER_STATUSES] } },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              id: true,
              orderNumber: true,
              couponToken: true,
              status: true,
              paymentStatus: true,
              totalAmount: true,
              createdAt: true,
              customer: { select: { name: true } },
            },
          },
        },
      });
      return NextResponse.json({
        tables: rows.map(serializeTableWithActiveOrder),
      });
    }

    // Storefront / student view: return lightweight public availability without order PII
    const tables = await prisma.table.findMany({
      where: requestedBranchId ? { branchId: requestedBranchId } : undefined,
      orderBy: { tableNumber: "asc" },
      select: {
        id: true,
        tableNumber: true,
        label: true,
        capacity: true,
        status: true,
        location: true,
        branchId: true,
      },
    });
    return NextResponse.json({ tables });
  } catch (error) {
    console.error("GET /api/tables error:", error);
    return NextResponse.json({ error: "Failed to load tables." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "CANTEEN_MANAGER" || !session.branchId) {
      return NextResponse.json(
        { error: "Only Canteen Managers can add tables to their assigned canteen." },
        { status: 403 }
      );
    }

    const body = await req.json();
    if (body?.branchId && String(body.branchId) !== session.branchId) {
      return NextResponse.json(
        { error: "You cannot add tables to another canteen." },
        { status: 403 }
      );
    }

    const tableNumber = Math.floor(Number(body?.tableNumber));
    if (!Number.isFinite(tableNumber) || tableNumber <= 0) {
      return NextResponse.json(
        { error: "Please enter a valid positive table number." },
        { status: 400 }
      );
    }

    const capacity = Math.floor(Number(body?.capacity ?? 4));
    if (!Number.isFinite(capacity) || capacity < 1 || capacity > 50) {
      return NextResponse.json(
        { error: "Seat capacity must be between 1 and 50." },
        { status: 400 }
      );
    }

    const duplicate = await prisma.table.findUnique({
      where: {
        branchId_tableNumber: {
          branchId: session.branchId,
          tableNumber,
        },
      },
    });
    if (duplicate) {
      return NextResponse.json(
        { error: `Table ${tableNumber} already exists in your canteen.` },
        { status: 400 }
      );
    }

    const table = await prisma.table.create({
      data: {
        branchId: session.branchId,
        tableNumber,
        label: String(body?.label || `Table ${tableNumber}`).trim() || `Table ${tableNumber}`,
        capacity,
        location: String(body?.location || "Main Hall").trim() || "Main Hall",
      },
    });
    return NextResponse.json({ table: serializeTableWithActiveOrder(table) }, { status: 201 });
  } catch (error) {
    console.error("POST /api/tables error:", error);
    return NextResponse.json({ error: "Failed to create table." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (
      !session ||
      (session.role !== "CANTEEN_MANAGER" &&
        session.role !== "CAFETERIA_STAFF") ||
      !session.branchId
    ) {
      return NextResponse.json(
        { error: "Only Canteen or Cafeteria staff can update table status." },
        { status: 403 }
      );
    }

    const body = await req.json();
    if (!body?.id) {
      return NextResponse.json(
        { error: "Table id is required." },
        { status: 400 }
      );
    }

    const existing = await prisma.table.findUnique({
      where: { id: String(body.id) },
    });
    if (!existing) {
      return NextResponse.json({ error: "Table not found." }, { status: 404 });
    }
    if (existing.branchId !== session.branchId) {
      return NextResponse.json(
        { error: "You do not have access to another canteen's tables." },
        { status: 403 }
      );
    }

    const data: {
      status?: TableStatus;
      tableNumber?: number;
      label?: string;
      capacity?: number;
      location?: string;
    } = {};

    if (body.status !== undefined) {
      const nextStatus = String(body.status) as TableStatus;
      if (!ALLOWED_STATUSES.includes(nextStatus)) {
        return NextResponse.json(
          { error: "Invalid table status." },
          { status: 400 }
        );
      }
      data.status = nextStatus;
    }

    const hasMetadataEdit =
      body.tableNumber !== undefined ||
      body.label !== undefined ||
      body.capacity !== undefined ||
      body.location !== undefined;

    if (hasMetadataEdit) {
      if (session.role !== "CANTEEN_MANAGER") {
        return NextResponse.json(
          { error: "Only Canteen Managers can edit table details." },
          { status: 403 }
        );
      }

      if (body.tableNumber !== undefined) {
        const nextNumber = Math.floor(Number(body.tableNumber));
        if (!Number.isFinite(nextNumber) || nextNumber <= 0) {
          return NextResponse.json(
            { error: "Please enter a valid positive table number." },
            { status: 400 }
          );
        }
        if (nextNumber !== existing.tableNumber) {
          const duplicate = await prisma.table.findUnique({
            where: {
              branchId_tableNumber: {
                branchId: session.branchId,
                tableNumber: nextNumber,
              },
            },
          });
          if (duplicate) {
            return NextResponse.json(
              { error: `Table ${nextNumber} already exists in your canteen.` },
              { status: 400 }
            );
          }
          data.tableNumber = nextNumber;
        }
      }

      if (body.capacity !== undefined) {
        const nextCapacity = Math.floor(Number(body.capacity));
        if (!Number.isFinite(nextCapacity) || nextCapacity < 1 || nextCapacity > 50) {
          return NextResponse.json(
            { error: "Seat capacity must be between 1 and 50." },
            { status: 400 }
          );
        }
        data.capacity = nextCapacity;
      }

      if (body.label !== undefined) {
        const fallbackNum = data.tableNumber ?? existing.tableNumber;
        data.label =
          String(body.label).trim() || `Table ${fallbackNum}`;
      }

      if (body.location !== undefined) {
        data.location = String(body.location).trim() || "Main Hall";
      }
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json(
        { error: "No valid table updates provided." },
        { status: 400 }
      );
    }

    const updated = await prisma.table.update({
      where: { id: existing.id },
      data,
      include: {
        orders: {
          where: { status: { in: [...ACTIVE_ORDER_STATUSES] } },
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            orderNumber: true,
            couponToken: true,
            status: true,
            paymentStatus: true,
            totalAmount: true,
            createdAt: true,
            customer: { select: { name: true } },
          },
        },
      },
    });
    return NextResponse.json({ table: serializeTableWithActiveOrder(updated) });
  } catch (error) {
    console.error("PATCH /api/tables error:", error);
    return NextResponse.json({ error: "Failed to update table." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "CANTEEN_MANAGER" || !session.branchId) {
      return NextResponse.json(
        { error: "Only Canteen Managers can remove tables." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Table id is required." }, { status: 400 });
    }

    const existing = await prisma.table.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Table not found." }, { status: 404 });
    }
    if (existing.branchId !== session.branchId) {
      return NextResponse.json(
        { error: "You do not have access to remove another canteen's tables." },
        { status: 403 }
      );
    }

    const activeOrderCount = await prisma.order.count({
      where: {
        tableId: id,
        status: { in: [...ACTIVE_ORDER_STATUSES] },
      },
    });
    if (activeOrderCount > 0) {
      return NextResponse.json(
        {
          error:
            "Cannot remove this table while active dine-in orders are assigned to it. Complete or cancel those orders first.",
        },
        { status: 400 }
      );
    }

    await prisma.table.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/tables error:", error);
    return NextResponse.json({ error: "Failed to delete table." }, { status: 500 });
  }
}
