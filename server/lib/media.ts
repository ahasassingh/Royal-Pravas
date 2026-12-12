import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { getDb } from "../queries/connection.js";

export const MAX_IMAGE_UPLOAD_BYTES = 3 * 1024 * 1024; // 3 MB (fits safely under Vercel 4.5 MB body limit)
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function detectImageMimeFromMagicBytes(
  bytes: Uint8Array,
): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WEBP: "RIFF" .... "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

export async function saveUploadedImage(params: {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
  uploadedBy: string | null;
}) {
  if (params.bytes.byteLength === 0) {
    throw new Error("Uploaded image file is empty.");
  }
  if (params.bytes.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error("Image exceeds the 3 MB maximum upload size.");
  }
  const detectedMime = detectImageMimeFromMagicBytes(params.bytes);
  if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.has(params.mimeType)) {
    throw new Error("Only valid JPEG, PNG, and WebP images are supported.");
  }
  if (detectedMime !== params.mimeType) {
    throw new Error("Image file signature does not match declared MIME type.");
  }

  const cleanFilename = params.filename.trim().slice(0, 255) || "image";
  const db = getDb();
  const [inserted] = await db
    .insert(schema.uploadedImages)
    .values({
      filename: cleanFilename,
      mimeType: detectedMime,
      sizeBytes: params.bytes.byteLength,
      data: Buffer.from(params.bytes),
      uploadedBy: params.uploadedBy,
    })
    .returning({
      id: schema.uploadedImages.id,
      mimeType: schema.uploadedImages.mimeType,
      sizeBytes: schema.uploadedImages.sizeBytes,
    });

  return {
    id: inserted.id,
    url: `/api/images/${inserted.id}`,
    mimeType: inserted.mimeType,
    sizeBytes: inserted.sizeBytes,
  };
}

export async function loadUploadedImageById(id: number) {
  const db = getDb();
  const [row] = await db
    .select({
      id: schema.uploadedImages.id,
      mimeType: schema.uploadedImages.mimeType,
      data: schema.uploadedImages.data,
    })
    .from(schema.uploadedImages)
    .where(eq(schema.uploadedImages.id, id))
    .limit(1);
  return row ?? null;
}
