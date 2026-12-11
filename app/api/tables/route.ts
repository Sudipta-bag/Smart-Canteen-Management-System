import { NextRequest, NextResponse } from "next/server";
import { TableStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getServerSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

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

      const tables = await prisma.table.findMany({
        where: { branchId: session.branchId },
        orderBy: { tableNumber: "asc" },
      });
      return NextResponse.json({ tables });
    }

    const tables = await prisma.table.findMany({
      where: requestedBranchId ? { branchId: requestedBranchId } : undefined,
      orderBy: { tableNumber: "asc" },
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
        label: String(body?.label || `Table ${tableNumber}`).trim(),
        capacity: Math.max(1, Math.floor(Number(body?.capacity || 4))),
        location: String(body?.location || "Main Hall").trim(),
      },
    });
    return NextResponse.json({ table }, { status: 201 });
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
    if (!body?.id || !body?.status) {
      return NextResponse.json(
        { error: "Table id and status are required." },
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

    const table = await prisma.table.update({
      where: { id: existing.id },
      data: { status: body.status as TableStatus },
    });
    return NextResponse.json({ table });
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

    await prisma.table.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/tables error:", error);
    return NextResponse.json({ error: "Failed to delete table." }, { status: 500 });
  }
}
