import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getServerSession } from "@/lib/auth";
import { notifyRoles } from "@/services/notificationService";

export async function GET() {
  try {
    const departments = await prisma.department.findMany({
      orderBy: { name: "asc" },
    });
    return NextResponse.json({ departments });
  } catch (error) {
    console.error("GET /api/departments error:", error);
    return NextResponse.json(
      { error: "Failed to load departments." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admins can add departments." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const name = String(body?.name ?? "").trim();
    const code = body?.code ? String(body.code).trim().toUpperCase() : null;

    if (!name) {
      return NextResponse.json(
        { error: "Department name is required." },
        { status: 400 }
      );
    }

    const department = await prisma.department.create({
      data: { name, code },
    });

    await notifyRoles({
      accountTypes: ["UNIVERSITY", "ADMIN"],
      excludeRecipientId: session.customerId,
      title: `New Department Added: ${department.name}`,
      message: `${session.name} registered academic department${department.code ? ` (${department.code})` : ""}.`,
      category: "ADMIN",
      link: "/university",
    });

    return NextResponse.json({ department }, { status: 201 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (msg.includes("Unique constraint")) {
      return NextResponse.json(
        { error: "This department name or code already exists." },
        { status: 400 }
      );
    }
    console.error("POST /api/departments error:", error);
    return NextResponse.json(
      { error: "Failed to add department." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only Admins can remove departments." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { error: "Department id is required." },
        { status: 400 }
      );
    }

    await prisma.department.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/departments error:", error);
    return NextResponse.json(
      { error: "Failed to delete department." },
      { status: 500 }
    );
  }
}
