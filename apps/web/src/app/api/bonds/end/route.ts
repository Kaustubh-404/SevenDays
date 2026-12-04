// POST /api/bonds/end — end a bond for both; no one is notified; shared visibility ends at once (FR-BOND-010).
import { BondEndRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { logEvent } from "@/lib/server/curse";
import type { BondRow } from "@/lib/server/social";

export const POST = route(
  { name: "bonds.end", auth: "handle", body: BondEndRequest, limits: ({ playerId }) => [per.day(`bondend:p:${playerId}`, 20)] },
  async (c) => {
    const { data } = await db().from("bonds").select("*").eq("id", c.body.bondId).maybeSingle();
    const bond = data as BondRow | null;
    if (!bond || ![bond.player_lo, bond.player_hi].includes(c.playerId)) return fail("not_found");
    if (bond.status === "ended") return { ok: true };
    await db().from("bonds").update({ status: "ended", ended_at: c.now.toISOString(), ended_by: c.playerId, ended_reason: "ended" }).eq("id", bond.id);
    // members of open summons who are no longer bonds of the creator are removed (P-SUMMON-d)
    await db().rpc("summons_prune_unbonded", { p_a: bond.player_lo, p_b: bond.player_hi });
    await logEvent("bond_ended", { playerId: c.playerId });
    return { ok: true };
  },
);
