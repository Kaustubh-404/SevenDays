import "server-only";
import { db } from "./supabase";
import { ApiError } from "./errors";

export type Caller = { playerId: string; isAnonymous: boolean; email: string | null };

/** Verify `Authorization: Bearer <Supabase access token>` with Supabase (auth.getUser — not just decoding). */
export async function getCaller(req: Request): Promise<Caller | null> {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (!m?.[1]) return null;
  const { data, error } = await db().auth.getUser(m[1]);
  if (error || !data.user) return null;
  return {
    playerId: data.user.id,
    isAnonymous: Boolean(data.user.is_anonymous),
    email: data.user.email ?? null,
  };
}

export async function requireCaller(req: Request): Promise<Caller> {
  const c = await getCaller(req);
  if (!c) throw new ApiError("unauthenticated");
  return c;
}

export type ProfileRow = {
  player_id: string;
  handle: string;
  display_name: string;
  epitaph: string | null;
  avatar_kind: "costume" | "photo";
  costume_id: string;
  avatar_path: string | null;
  tz: string | null;
  show_city: boolean;
  previous_handle: string | null;
  handle_changed_at: string | null;
  search_hidden_at: string | null;
  claimed_at: string;
  is_demo: boolean;
};

export async function getProfile(playerId: string): Promise<ProfileRow | null> {
  const { data } = await db().from("profiles").select("*").eq("player_id", playerId).maybeSingle();
  return (data as ProfileRow | null) ?? null;
}

/** Make sure a players row exists for an authenticated caller (anonymous-first, §8.1). */
export async function ensurePlayer(
  playerId: string,
  opts: { ageOk?: boolean; tz?: string | null; city?: string | null; country?: string | null; cityOptIn?: boolean } = {},
): Promise<void> {
  const patch: Record<string, unknown> = { id: playerId };
  if (opts.ageOk) patch["age_ok"] = true;
  if (opts.tz) patch["tz"] = opts.tz.slice(0, 64);
  if (opts.cityOptIn !== undefined) {
    patch["city_opt_in"] = opts.cityOptIn;
    patch["city"] = opts.cityOptIn ? (opts.city?.slice(0, 60) ?? null) : null;
    patch["country"] = opts.cityOptIn ? (opts.country?.slice(0, 2) ?? null) : null;
  }
  const { error } = await db().from("players").upsert(patch, { onConflict: "id", ignoreDuplicates: false });
  if (error) throw new ApiError("internal");
}
