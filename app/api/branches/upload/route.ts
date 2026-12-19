import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { ImageUploadError, saveUploadedImage } from "@/lib/imageUpload";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (
      !session ||
      (session.role !== "ADMIN" && session.role !== "CANTEEN_MANAGER")
    ) {
      return NextResponse.json(
        { error: "Only Admins or Canteen Managers can upload canteen photos." },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const requestedBranchId = formData.get("branchId");
    const targetBranchId =
      session.role === "ADMIN"
        ? typeof requestedBranchId === "string" && requestedBranchId.trim()
          ? requestedBranchId.trim()
          : null
        : session.branchId;

    if (!targetBranchId) {
      return NextResponse.json(
        { error: "Branch ID is required to upload a canteen photo." },
        { status: 400 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please choose an image file from your device." },
        { status: 400 }
      );
    }

    const result = await saveUploadedImage({
      folder: "branches",
      branchId: targetBranchId,
      file,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    if (error instanceof ImageUploadError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("POST /api/branches/upload error:", error);
    return NextResponse.json(
      { error: "Failed to upload canteen photo." },
      { status: 500 }
    );
  }
}
