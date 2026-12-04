// GET /api/whispers — the in-app inbox (FR-WHISPER-001/003/005). Rows hold ids + kind only; text renders client-side.
import { WhisperListQuery, type CostumeId, type WhisperItem, type WhisperKind } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { blockedEitherWay, profilesByIds } from "@/lib/server/people";

const REF_KIND: Record<WhisperKind, WhisperItem["ref"] extends infer R ? R extends { kind: infer K } ? K : never : never> = {
  bond_request: "bond", bond_formed: "bond", candle_flickering: "bond",
  your_turn: "room", game_finished: "room",
  polaroid_tagged: "polaroid", reaction: "polaroid",
  summon_new: "summon", summon_confirmed: "summon",
  curse_reminder: "node", ghost_lit: "node",
};

export const GET = route(
  { name: "whispers.list", auth: "handle", query: WhisperListQuery, limits: ({ playerId }) => [per.hour(`whispers:p:${playerId}`, 240)] },
  async (c) => {
    let q = db()
      .from("whispers")
      .select("id, kind, actor_id, ref_id, payload, created_at, read_at")
      .eq("recipient_id", c.playerId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(31);
    if (c.query.cursor) {
      const [t, id] = Buffer.from(c.query.cursor, "base64url").toString("utf8").split("|");
      if (t && id) q = q.or(`created_at.lt.${t},and(created_at.eq.${t},id.lt.${id})`);
    }
    const { data } = await q;
    const blocked = await blockedEitherWay(c.playerId);
    type Row = { id: string; kind: WhisperKind; actor_id: string | null; ref_id: string | null; payload: Record<string, unknown>; created_at: string; read_at: string | null };
    const rows = ((data ?? []) as Row[]).filter((r) => !r.actor_id || !blocked.has(r.actor_id));
    const page = rows.slice(0, 30);
    const actors = await profilesByIds(page.map((r) => r.actor_id).filter((x): x is string => Boolean(x)));
    const items: WhisperItem[] = page.map((r) => {
      const a = r.actor_id ? actors.get(r.actor_id) : undefined;
      return {
        id: r.id,
        kind: r.kind,
        actor: a ? { handle: a.handle, displayName: a.display_name, costumeId: a.costume_id as CostumeId } : null,
        ref: r.ref_id ? { kind: REF_KIND[r.kind], id: r.ref_id } : null,
        payload: r.payload as WhisperItem["payload"],
        createdAt: new Date(r.created_at).toISOString(),
        read: r.read_at !== null,
      };
    });
    const { count } = await db().from("whispers").select("id", { count: "exact", head: true }).eq("recipient_id", c.playerId).is("read_at", null);
    const last = page[page.length - 1];
    return {
      items,
      unread: count ?? 0,
      nextCursor: rows.length > 30 && last ? Buffer.from(`${last.created_at}|${last.id}`).toString("base64url") : null,
    };
  },
);
