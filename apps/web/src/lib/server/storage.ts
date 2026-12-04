import "server-only";
import { db } from "./supabase";

export const BUCKET = "polaroids";
/** Signed read URLs valid 1 hour (FR-WALL-006). Never a raw storage path to the client. */
export async function signedUrls(paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const uniq = [...new Set(paths.filter(Boolean))];
  if (uniq.length === 0) return out;
  const { data } = await db().storage.from(BUCKET).createSignedUrls(uniq, 3600);
  for (const r of data ?? []) if (r.path && r.signedUrl) out.set(r.path, r.signedUrl);
  return out;
}
export async function signedUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  return (await signedUrls([path])).get(path) ?? null;
}
