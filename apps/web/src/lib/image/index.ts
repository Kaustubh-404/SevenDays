"use client";
// Client image pipeline (§8.8, FR-WALL-001/002, FR-PROF-004, P-PRIV-f): decode honouring EXIF orientation, draw to a
// canvas (≤ 1600 px long edge; avatars a 512 px square crop), re-encode to WebP 0.82 (JPEG 0.85 fallback). The
// re-encode drops every EXIF block, including GPS. Over 2 MB → retry at quality −0.1 down to 0.6, then refuse.
import { AVATAR_EDGE, POLAROID_MAX_BYTES, POLAROID_MAX_EDGE } from "@sd/contracts";

export type ProcessedImage = { blob: Blob; ext: "webp" | "jpg"; width: number; height: number; bytes: number };
export class ImageError extends Error {
  constructor(public readonly code: "unsupported" | "too_large" | "decode_failed") {
    super(code);
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, q: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, q));
}

export async function processImage(file: File, purpose: "polaroid" | "avatar" = "polaroid"): Promise<ProcessedImage> {
  if (!file.type.startsWith("image/") && !/\.(heic|heif)$/i.test(file.name)) throw new ImageError("unsupported");
  let bmp: ImageBitmap;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ImageError("decode_failed");
  }
  let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height, w: number, h: number;
  if (purpose === "avatar") {
    const side = Math.min(bmp.width, bmp.height);
    sx = Math.floor((bmp.width - side) / 2);
    sy = Math.floor((bmp.height - side) / 2);
    sw = sh = side;
    w = h = Math.min(AVATAR_EDGE, side);
  } else {
    const scale = Math.min(1, POLAROID_MAX_EDGE / Math.max(bmp.width, bmp.height));
    w = Math.max(1, Math.round(bmp.width * scale));
    h = Math.max(1, Math.round(bmp.height * scale));
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageError("decode_failed");
  ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, w, h);
  bmp.close();

  let type = "image/webp";
  let q = 0.82;
  let blob = await toBlob(canvas, type, q);
  if (!blob || blob.type !== "image/webp") {
    type = "image/jpeg";
    q = 0.85;
    blob = await toBlob(canvas, type, q);
  }
  while (blob && blob.size > POLAROID_MAX_BYTES && q > 0.6 + 1e-9) {
    q = Math.max(0.6, q - 0.1);
    blob = await toBlob(canvas, type, q);
  }
  if (!blob) throw new ImageError("decode_failed");
  if (blob.size > POLAROID_MAX_BYTES) throw new ImageError("too_large");
  return { blob, ext: type === "image/webp" ? "webp" : "jpg", width: w, height: h, bytes: blob.size };
}
