// POST /api/bonds/[id]/relight — "thinking of you": +15 once per UTC day per bond (FR-CANDLE-006).
import { candleState, flameNow } from "@sd/haunt-core";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { bondEvent, type BondRow } from "@/lib/server/social";

export const POST = route<undefined, undefined, { id: string }>(
  { name: "bonds.relight", auth: "handle", limits: ({ playerId }) => [per.hour(`relight:p:${playerId}`, 30)] },
  async (c) => {
    const { data } = await db().from("bonds").select("*").eq("id", c.params.id).maybeSingle();
    const bond = data as BondRow | null;
    if (!bond || ![bond.player_lo, bond.player_hi].includes(c.playerId) || bond.status !== "active") return fail("not_bonded");
    const delta = await bondEvent(bond.id, "relight", `${bond.id}:${c.now.toISOString().slice(0, 10)}`, c.playerId, c.now);
    const { data: after } = await db().from("bonds").select("stored_flame, last_event_at").eq("id", bond.id).single();
    const a = after as { stored_flame: number | string; last_event_at: string };
    const flame = flameNow(Number(a.stored_flame), new Date(a.last_event_at), c.now);
    return { flame, candle: candleState(flame), capped: delta === 0, delta, shareText: "🕯 lit a candle for you on Seven Days" };
  },
);
