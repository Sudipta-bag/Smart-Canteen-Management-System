import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";
import { ImageUploadError, saveUploadedImage } from "@/lib/imageUpload";

export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session || session.role !== "CANTEEN_MANAGER" || !session.branchId) {
      return NextResponse.json(
        { error: "Only Canteen Managers can upload a photo for their own canteen." },
        { status: 403 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please choose an image file from your device." },
        { status: 400 }
      );
    }

    const result = await saveUploadedImage({
      folder: "branches",
      branchId: session.branchId,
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
