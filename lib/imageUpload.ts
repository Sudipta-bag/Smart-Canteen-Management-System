import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_VERCEL_DATA_URI_BYTES = 2 * 1024 * 1024;

export class ImageUploadError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function isReadOnlyFsError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  return code === "EROFS" || code === "EACCES" || code === "EPERM";
}

/**
 * Persists an uploaded image to local disk when writable, or encodes it as a
 * base64 data URI on read-only serverless environments such as Vercel.
 */
export async function saveUploadedImage(options: {
  folder: "branches" | "menu";
  branchId: string;
  file: File;
}): Promise<{ url: string }> {
  const rawType = options.file.type.toLowerCase();
  const ext = MIME_TO_EXT[rawType];
  if (!ext) {
    throw new ImageUploadError(
      "Unsupported file type. Allowed: JPG, PNG, WebP, GIF.",
      400
    );
  }

  if (options.file.size > MAX_FILE_BYTES) {
    throw new ImageUploadError("Image must be 5 MB or smaller.", 400);
  }

  const normalizedMime = rawType === "image/jpg" ? "image/jpeg" : rawType;
  const buf = Buffer.from(await options.file.arrayBuffer());

  if (process.env.VERCEL !== "1") {
    const safeBranch = options.branchId.replace(/[^a-zA-Z0-9_-]/g, "") || "default";
    const filename = `${safeBranch}-${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
    const dir = path.join(process.cwd(), "uploads", options.folder);

    try {
      await fs.mkdir(dir, { recursive: true });
      await fs.writeFile(path.join(dir, filename), buf);
      return { url: `/api/${options.folder}/photo/${filename}` };
    } catch (err) {
      if (!isReadOnlyFsError(err)) {
        throw err;
      }
    }
  }

  if (buf.length > MAX_VERCEL_DATA_URI_BYTES) {
    throw new ImageUploadError(
      "Image is too large for cloud storage. Please choose or compress an image under 2 MB.",
      413
    );
  }

  return { url: `data:${normalizedMime};base64,${buf.toString("base64")}` };
}
