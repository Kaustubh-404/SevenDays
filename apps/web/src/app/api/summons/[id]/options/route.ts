// POST /api/summons/[id]/options — the creator adds new times when every option is past (FR-SUMMON-008).
import { SUMMON_DEFAULT_DURATION, SUMMON_MIN_LEAD_MS, SummonAddOptionsRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { loadSummons, oneSummon } from "@/lib/server/summons";

export const POST = route<import("zod").infer<typeof SummonAddOptionsRequest>, undefined, { id: string }>(
  { name: "summons.options", auth: "handle", body: SummonAddOptionsRequest, limits: ({ playerId }) => [per.hour(`sopt:p:${playerId}`, 30)] },
  async (c) => {
    const [item] = await loadSummons([c.params.id]);
    if (!item || item.row.creator_id !== c.playerId) return fail("forbidden");
    if (item.row.status !== "open") return fail("summon_expired");
    const opts = c.body.options.map((o) => ({ startsAt: new Date(o.startsAt), durationMin: o.durationMin ?? SUMMON_DEFAULT_DURATION[item.row.kind] }));
    if (opts.some((o) => o.startsAt.getTime() < c.now.getTime() + SUMMON_MIN_LEAD_MS)) return fail("option_past");
    // past options are useless now: drop them (their votes cascade), keep ≤ 4 in total
    await db().from("summon_options").delete().eq("summon_id", item.row.id).lte("starts_at", c.now.toISOString());
    const future = item.options.filter((o) => new Date(o.starts_at) > c.now).length;
    if (future + opts.length > 4) return fail("invalid_request");
    await db().from("summon_options").insert(opts.map((o) => ({ summon_id: item.row.id, starts_at: o.startsAt.toISOString(), duration_min: o.durationMin })));
    return { summon: await oneSummon(item.row.id, c.playerId, c.now) };
  },
);
