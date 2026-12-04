import "server-only";
import type { AvatarDto, CostumeId, MinimalCardDto, PolaroidDto, ProfileDto, ReactionKind } from "@sd/contracts";
import { db } from "./supabase";
import { signedUrls } from "./storage";
import type { ProfileRow } from "./auth";

export const PROFILE_COLS =
  "player_id, handle, display_name, epitaph, avatar_kind, costume_id, avatar_path, tz, show_city, previous_handle, " +
  "handle_changed_at, search_hidden_at, claimed_at, is_demo";

export async function profileByHandle(handle: string): Promise<ProfileRow | null> {
  const { data } = await db().from("profiles").select(PROFILE_COLS).eq("handle", handle).maybeSingle();
  return (data as unknown as ProfileRow | null) ?? null;
}
export async function profilesByIds(ids: string[]): Promise<Map<string, ProfileRow>> {
  const uniq = [...new Set(ids)];
  if (uniq.length === 0) return new Map();
  const { data } = await db().from("profiles").select(PROFILE_COLS).in("player_id", uniq);
  return new Map(((data ?? []) as unknown as ProfileRow[]).map((p) => [p.player_id, p]));
}

/** Photo avatars are shown only to self and bonds; everyone else sees the costume (FR-PROF-007). */
export function avatarDto(p: ProfileRow, photoUrl: string | null): AvatarDto {
  return {
    kind: p.avatar_kind === "photo" && photoUrl ? "photo" : "costume",
    costumeId: p.costume_id as CostumeId,
    url: p.avatar_kind === "photo" ? photoUrl : null,
  };
}
export async function profileDtos(rows: ProfileRow[], withPhotos: boolean): Promise<Map<string, ProfileDto>> {
  const urls = withPhotos
    ? await signedUrls(rows.filter((r) => r.avatar_kind === "photo" && r.avatar_path).map((r) => r.avatar_path!))
    : new Map<string, string>();
  return new Map(
    rows.map((r) => [
      r.player_id,
      {
        handle: r.handle,
        displayName: r.display_name,
        epitaph: r.epitaph,
        avatar: avatarDto(r, r.avatar_path ? (urls.get(r.avatar_path) ?? null) : null),
      },
    ]),
  );
}
export async function profileDto(r: ProfileRow, withPhoto: boolean): Promise<ProfileDto> {
  return (await profileDtos([r], withPhoto)).get(r.player_id)!;
}
export function minimalCard(r: ProfileRow): MinimalCardDto {
  return { handle: r.handle, displayName: r.display_name, avatar: { kind: "costume", costumeId: r.costume_id as CostumeId } };
}

/** All active bond partner ids of a player. */
export async function activeBondPartners(playerId: string): Promise<string[]> {
  const { data } = await db()
    .from("bonds")
    .select("player_lo, player_hi")
    .or(`player_lo.eq.${playerId},player_hi.eq.${playerId}`)
    .eq("status", "active");
  return ((data ?? []) as { player_lo: string; player_hi: string }[]).map((b) =>
    b.player_lo === playerId ? b.player_hi : b.player_lo,
  );
}
export async function blockedEitherWay(playerId: string): Promise<Set<string>> {
  const { data } = await db()
    .from("blocks")
    .select("blocker_id, blocked_id")
    .or(`blocker_id.eq.${playerId},blocked_id.eq.${playerId}`);
  const s = new Set<string>();
  for (const b of (data ?? []) as { blocker_id: string; blocked_id: string }[]) {
    s.add(b.blocker_id === playerId ? b.blocked_id : b.blocker_id);
  }
  return s;
}

type PolaroidRow = {
  id: string;
  author_id: string;
  storage_path: string;
  width: number;
  height: number;
  caption: string | null;
  alt: string;
  hidden_at: string | null;
  created_at: string;
};

/**
 * Visible Polaroids for a viewer (FR-WALL-005): own, plus active bonds' — not hidden (except own), not deleted, no block
 * either way, and not reported by this viewer (hidden for the reporter at once, FR-WALL-011). Newest first, no ranking.
 */
export async function visiblePolaroids(
  viewer: string,
  opts: { authorIds?: string[]; cursor?: string | null; limit?: number } = {},
): Promise<{ items: PolaroidDto[]; nextCursor: string | null }> {
  const limit = opts.limit ?? 20;
  const partners = await activeBondPartners(viewer);
  const blocked = await blockedEitherWay(viewer);
  let authors = [viewer, ...partners].filter((id) => !blocked.has(id));
  if (opts.authorIds) authors = authors.filter((a) => opts.authorIds!.includes(a));
  if (authors.length === 0) return { items: [], nextCursor: null };
  const { data: reported } = await db()
    .from("reports")
    .select("target_id")
    .eq("reporter_id", viewer)
    .eq("target_type", "polaroid");
  const hiddenForMe = new Set(((reported ?? []) as { target_id: string }[]).map((r) => r.target_id));

  let q = db()
    .from("polaroids")
    .select("id, author_id, storage_path, width, height, caption, alt, hidden_at, created_at")
    .in("author_id", authors)
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 10);
  if (opts.cursor) {
    const [t, id] = Buffer.from(opts.cursor, "base64url").toString("utf8").split("|");
    if (t && id) q = q.or(`created_at.lt.${t},and(created_at.eq.${t},id.lt.${id})`);
  }
  const { data } = await q;
  const rows = ((data ?? []) as PolaroidRow[])
    .filter((r) => !hiddenForMe.has(r.id))
    .filter((r) => r.author_id === viewer || r.hidden_at === null);
  const page = rows.slice(0, limit);
  const more = rows.length > limit;
  return { items: await polaroidDtos(page, viewer), nextCursor: more && page.length ? cursorOf(page[page.length - 1]!) : null };
}

const cursorOf = (r: PolaroidRow) => Buffer.from(`${r.created_at}|${r.id}`, "utf8").toString("base64url");

export async function polaroidDtos(rows: PolaroidRow[], viewer: string): Promise<PolaroidDto[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const [urls, authors, { data: tags }, { data: reactions }] = await Promise.all([
    signedUrls(rows.map((r) => r.storage_path)),
    profilesByIds(rows.map((r) => r.author_id)),
    db().from("polaroid_tags").select("polaroid_id, tagged_id").in("polaroid_id", ids),
    db().from("reactions").select("polaroid_id, player_id, kind").in("polaroid_id", ids),
  ]);
  const tagRows = (tags ?? []) as { polaroid_id: string; tagged_id: string }[];
  const reactRows = (reactions ?? []) as { polaroid_id: string; player_id: string; kind: ReactionKind }[];
  // Tags of ended bonds aren't shown (§15.8 item 4): only tags that are still active bonds of the author.
  const tagged = await profilesByIds(tagRows.map((t) => t.tagged_id));
  const reactors = await profilesByIds(reactRows.map((r) => r.player_id));
  const authorDtos = await profileDtos([...authors.values()], true);
  // Tags of ended bonds aren't shown (§15.8 item 4): keep only tags that are still active bonds of the author.
  const everyone = [...new Set([...rows.map((r) => r.author_id), ...tagRows.map((t) => t.tagged_id)])];
  const { data: liveBonds } = everyone.length
    ? await db().from("bonds").select("player_lo, player_hi").eq("status", "active").in("player_lo", everyone).in("player_hi", everyone)
    : { data: [] };
  const bonded = new Set(((liveBonds ?? []) as { player_lo: string; player_hi: string }[]).map((b) => `${b.player_lo}|${b.player_hi}`));
  const isBonded = (a: string, b: string) => bonded.has(a < b ? `${a}|${b}` : `${b}|${a}`);
  const out: PolaroidDto[] = [];
  for (const r of rows) {
    const isMine = r.author_id === viewer;
    const mine = reactRows.filter((x) => x.polaroid_id === r.id && x.player_id === viewer).map((x) => x.kind);
    const list = isMine
      ? (["candle", "laugh", "boo"] as const).map((k) => ({
          kind: k,
          handles: reactRows
            .filter((x) => x.polaroid_id === r.id && x.kind === k)
            .map((x) => reactors.get(x.player_id)?.handle)
            .filter((h): h is string => Boolean(h)),
        }))
      : null;
    const a = authorDtos.get(r.author_id);
    out.push({
      id: r.id,
      author: {
        handle: a?.handle ?? "someone",
        displayName: a?.displayName ?? "Someone",
        avatar: a?.avatar ?? { kind: "costume", costumeId: "bedsheet_ghost", url: null },
      },
      isMine,
      imageUrl: urls.get(r.storage_path) ?? null,
      width: r.width,
      height: r.height,
      caption: r.caption ?? "",
      alt: r.alt || r.caption || "A Polaroid",
      tags: tagRows
        .filter((t) => t.polaroid_id === r.id && isBonded(r.author_id, t.tagged_id))
        .map((t) => tagged.get(t.tagged_id)?.handle)
        .filter((h): h is string => Boolean(h))
        .map((handle) => ({ handle })),
      reactions: { mine, list },
      hidden: r.hidden_at !== null,
      createdAt: new Date(r.created_at).toISOString(),
    });
  }
  return out;
}
