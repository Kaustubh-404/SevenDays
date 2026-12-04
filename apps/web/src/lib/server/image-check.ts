import "server-only";
import { hasMetadata, imageDimensions } from "@sd/privacy";
import { POLAROID_MAX_EDGE } from "@sd/contracts";
import { db } from "./supabase";

/**
 * Defence in depth for P-PRIV-f / §15.8: the phone re-encodes and strips EXIF/GPS, but the server re-checks the stored
 * object before a post (or photo avatar) goes live: a real WebP/JPEG, within 1600 px, matching the claimed size, with no
 * EXIF or XMP block. A failing object is deleted.
 */
export async function verifyStoredImage(
  path: string,
  claimed?: { width: number; height: number },
): Promise<"ok" | "unsupported_media_type" | "payload_too_large" | "not_found"> {
  const { data, error } = await db().storage.from("polaroids").download(path);
  if (error || !data) return "not_found";
  const bytes = new Uint8Array(await data.arrayBuffer());
  const dims = imageDimensions(bytes);
  const bad =
    !dims ||
    (dims.format !== "webp" && dims.format !== "jpeg") ||
    dims.width > POLAROID_MAX_EDGE ||
    dims.height > POLAROID_MAX_EDGE ||
    (claimed !== undefined && (dims.width !== claimed.width || dims.height !== claimed.height)) ||
    hasMetadata(bytes);
  if (bad) {
    await db().storage.from("polaroids").remove([path]);
    return "unsupported_media_type";
  }
  return "ok";
}
