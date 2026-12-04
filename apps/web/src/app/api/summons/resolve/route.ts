// GET /api/summons/resolve?token= — map a /s/ link to its summon for members only; never grants membership
// (FR-SUMMON-010; spec-decisions #15).
import { SummonResolveQuery } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { tokenHash } from "@/lib/server/tokens";

export const GET = route(
  { name: "summons.resolve", auth: "handle", query: SummonResolveQuery, limits: ({ playerId }) => [per.hour(`sres:p:${playerId}`, 60)] },
  async (c) => {
    const { data } = await db().from("summons").select("id").eq("token_hash", await tokenHash(c.query.token)).maybeSingle();
    const id = (data as { id: string } | null)?.id;
    if (!id) return fail("not_found");
    const { data: m } = await db().from("summon_members").select("player_id").eq("summon_id", id).eq("player_id", c.playerId).maybeSingle();
    if (!m) return fail("not_found");
    return { summonId: id };
  },
);
