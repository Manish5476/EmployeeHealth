import { supabase } from "@/integrations/supabase/client";

const PROFILE_PHOTO_BUCKET = "profile-photos";

export interface CompressedImageResult {
  blob: Blob;
  contentType: string;
  extension: "webp" | "jpg";
  width: number;
  height: number;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), mimeType, quality));
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Compresses an uploaded image client-side with high-quality bicubic smoothing.
 * Keeps crisp portrait detail (up to 640px) while targeting <= 180 KB.
 */
export async function compressProfileImage(
  file: File,
  options?: { maxDimension?: number; maxBytes?: number },
): Promise<CompressedImageResult> {
  const maxDimension = options?.maxDimension ?? 640;
  const maxBytes = options?.maxBytes ?? 180 * 1024;

  const img = await loadImageElement(file);
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Prefer WebP for sharp quality at small size; fall back to JPEG if unsupported
  const qualities = [0.9, 0.85, 0.78, 0.72];
  let bestBlob: Blob | null = null;
  let mimeType = "image/webp";
  let extension: "webp" | "jpg" = "webp";

  for (const q of qualities) {
    const attempt = await canvasToBlob(canvas, "image/webp", q);
    if (!attempt || attempt.type !== "image/webp") {
      mimeType = "image/jpeg";
      extension = "jpg";
      break;
    }
    bestBlob = attempt;
    if (attempt.size <= maxBytes) break;
  }

  if (mimeType === "image/jpeg") {
    for (const q of qualities) {
      const attempt = await canvasToBlob(canvas, "image/jpeg", q);
      if (attempt) {
        bestBlob = attempt;
        if (attempt.size <= maxBytes) break;
      }
    }
  }

  if (!bestBlob) throw new Error("Failed to compress image");

  return {
    blob: bestBlob,
    contentType: mimeType,
    extension,
    width: targetW,
    height: targetH,
  };
}

export function extractProfilePhotoPath(url?: string | null): string | null {
  if (!url || !url.includes(`/object/public/${PROFILE_PHOTO_BUCKET}/`)) return null;
  const afterBucket = url.split(`/object/public/${PROFILE_PHOTO_BUCKET}/`)[1];
  if (!afterBucket) return null;
  return decodeURIComponent(afterBucket.split("?")[0] || "");
}

export async function deleteProfilePhotoFromSupabase(url?: string | null): Promise<void> {
  const path = extractProfilePhotoPath(url);
  if (!path) return;
  const { error } = await supabase.storage.from(PROFILE_PHOTO_BUCKET).remove([path]);
  if (error) {
    console.warn("Failed to remove old profile photo from bucket:", error.message);
  }
}

/**
 * Compresses the image and uploads it to Supabase Storage (`profile-photos`),
 * replacing any existing object at the same path and deleting `previousUrl` if
 * it used a different path/extension.
 */
export async function uploadProfilePhotoToSupabase(
  file: File,
  folder: "employees" | "family",
  recordKey: string,
  previousUrl?: string | null,
): Promise<{ url: string; storedInSupabase: boolean }> {
  const compressed = await compressProfileImage(file);
  const safeKey = recordKey.replace(/[^a-zA-Z0-9_-]/g, "_");
  const objectPath = `${folder}/${safeKey}.${compressed.extension}`;

  const { error: uploadErr } = await supabase.storage
    .from(PROFILE_PHOTO_BUCKET)
    .upload(objectPath, compressed.blob, {
      contentType: compressed.contentType,
      upsert: true,
      cacheControl: "3600",
    });

  if (!uploadErr) {
    const oldPath = extractProfilePhotoPath(previousUrl);
    if (oldPath && oldPath !== objectPath) {
      await supabase.storage.from(PROFILE_PHOTO_BUCKET).remove([oldPath]);
    }
    const { data } = supabase.storage.from(PROFILE_PHOTO_BUCKET).getPublicUrl(objectPath);
    if (data?.publicUrl) {
      return { url: `${data.publicUrl}?v=${Date.now()}`, storedInSupabase: true };
    }
  } else {
    console.warn("Supabase storage upload failed, using compressed data URL fallback:", uploadErr.message);
  }

  const fallbackUrl = await blobToDataUrl(compressed.blob);
  return { url: fallbackUrl, storedInSupabase: false };
}
