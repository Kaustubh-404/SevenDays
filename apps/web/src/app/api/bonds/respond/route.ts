// POST /api/bonds/respond — accept (active, flame 100, bond_formed to both) or decline silently (FR-BOND-003/004).
import { BondRespondRequest, MAX_ACTIVE_BONDS } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { activateBond, bondCounts, isBlockedEither, type BondRow } from "@/lib/server/social";

export const POST = route(
  { name: "bonds.respond", auth: "handle", body: BondRespondRequest, limits: ({ playerId }) => [per.hour(`bondresp:p:${playerId}`, 60)] },
  async (c) => {
    const me = c.playerId;
    const { data } = await db().from("bonds").select("*").eq("id", c.body.bondId).maybeSingle();
    const bond = data as BondRow | null;
    if (!bond || ![bond.player_lo, bond.player_hi].includes(me)) return fail("not_found");
    if (bond.status !== "pending" || bond.requested_by === me) return fail("illegal_transition");
    const other = bond.player_lo === me ? bond.player_hi : bond.player_lo;
    if (await isBlockedEither(me, other)) return fail("not_found");
    if (!c.body.accept) {
      await db().from("bonds").update({ status: "ended", ended_at: c.now.toISOString(), ended_by: me, ended_reason: "declined" }).eq("id", bond.id);
      return { bond: { status: "ended" } };
    }
    const counts = await bondCounts(me);
    if (counts.active >= MAX_ACTIVE_BONDS) return fail("bond_limit");
    const active = await activateBond(bond, me);
    return { bond: { status: active.status } };
  },
);
