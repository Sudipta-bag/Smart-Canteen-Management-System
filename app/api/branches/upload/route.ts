import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth";

const UPLOAD_DIR = path.join(process.cwd(), "uploads", "branches");
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
};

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

    const ext = MIME_TO_EXT[file.type.toLowerCase()];
    if (!ext) {
      return NextResponse.json(
        { error: "Unsupported image format. Please choose JPG, PNG, WebP, or GIF." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Image is too large. Maximum allowed size is 5 MB." },
        { status: 400 }
      );
    }

    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const safeBranch = session.branchId.replace(/[^a-zA-Z0-9_-]/g, "");
    const filename = `${safeBranch}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`;
    const destPath = path.join(UPLOAD_DIR, filename);

    const bytes = await file.arrayBuffer();
    await fs.writeFile(destPath, Buffer.from(bytes));

    return NextResponse.json(
      { url: `/api/branches/photo/${filename}` },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/branches/upload error:", error);
    return NextResponse.json(
      { error: "Failed to upload canteen photo." },
      { status: 500 }
    );
  }
}
