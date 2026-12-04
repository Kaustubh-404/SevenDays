// POST /api/reactions — toggle 🕯 😂 👻 (FR-WALL-008). Only the author sees who reacted; no one sees totals.
// on=true relights the reactor↔author candle (+5, ≤ 3/day/bond); the author's whisper is batched hourly.
import { ReactionRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { logEvent } from "@/lib/server/curse";
import { bondBetween, bondEvent, whisper } from "@/lib/server/social";
import { polaroidDtos, visiblePolaroids } from "@/lib/server/people";

export const POST = route(
  { name: "reactions", auth: "handle", body: ReactionRequest, limits: ({ playerId }) => [per.hour(`react:p:${playerId}`, 120)] },
  async (c) => {
    const me = c.playerId;
    const { data } = await db().from("polaroids").select("id, author_id, storage_path, width, height, caption, alt, hidden_at, created_at, deleted_at").eq("id", c.body.polaroidId).maybeSingle();
    const p = data as { id: string; author_id: string; deleted_at: string | null; hidden_at: string | null } | null;
    if (!p || p.deleted_at) return fail("not_found");
    // must be able to see it
    const { items } = await visiblePolaroids(me, { authorIds: [p.author_id], limit: 200 });
    if (!items.some((x) => x.id === p.id)) return fail("not_found");
    if (c.body.on) {
      await db().from("reactions").upsert({ polaroid_id: p.id, player_id: me, kind: c.body.kind }, { onConflict: "polaroid_id,player_id,kind", ignoreDuplicates: true });
      if (p.author_id !== me) {
        const bond = await bondBetween(me, p.author_id);
        if (bond?.status === "active") await bondEvent(bond.id, "reaction", `${p.id}:${me}:${c.body.kind}`, me, c.now);
        // batched per Polaroid per UTC hour: "Meera and 2 others reacted"
        const hour = c.now.toISOString().slice(0, 13);
        const { count } = await db().from("reactions").select("player_id", { count: "exact", head: true }).eq("polaroid_id", p.id).neq("player_id", p.author_id);
        const n = Math.max(1, count ?? 1);
        await whisper(p.author_id, "reaction", { actor: me, ref: p.id, payload: { count: n }, bucket: `${p.id}:${hour}` });
        // keep the hourly batch current ("Meera and 2 others reacted") and unread
        await db().from("whispers").update({ payload: { count: n }, actor_id: me, read_at: null })
          .eq("recipient_id", p.author_id).eq("kind", "reaction").eq("ref_id", p.id).eq("dedupe_bucket", `${p.id}:${hour}`);
      }
      await logEvent("reaction_added", { playerId: me });
    } else {
      await db().from("reactions").delete().eq("polaroid_id", p.id).eq("player_id", me).eq("kind", c.body.kind);
    }
    const [dto] = await polaroidDtos([data as never], me);
    return { reactions: dto!.reactions };
  },
);
