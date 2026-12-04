// POST /api/summons/[id]/confirm — the creator confirms any valid future option (FR-SUMMON-005).
import { SummonConfirmRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { onConfirmed, oneSummon } from "@/lib/server/summons";

export const POST = route<import("zod").infer<typeof SummonConfirmRequest>, undefined, { id: string }>(
  { name: "summons.confirm", auth: "handle", body: SummonConfirmRequest, limits: ({ playerId }) => [per.hour(`sconf:p:${playerId}`, 60)] },
  async (c) => {
    const s = await oneSummon(c.params.id, c.playerId, c.now);
    if (!s) return fail("not_found");
    if (!s.isCreator) return fail("forbidden");
    if (s.status === "confirmed") return fail("already_confirmed");
    if (s.status !== "open") return fail("summon_expired");
    const opt = s.options.find((o) => o.id === c.body.optionId);
    if (!opt) return fail("invalid_request");
    if (opt.past) return fail("option_past");
    const { data } = await db()
      .from("summons")
      .update({ status: "confirmed", confirmed_option_id: opt.id, confirmed_at: c.now.toISOString() })
      .eq("id", s.id)
      .eq("status", "open")
      .select("id")
      .maybeSingle();
    if (!data) return fail("already_confirmed");
    await onConfirmed(s.id, c.playerId, c.now);
    return { summon: await oneSummon(s.id, c.playerId, c.now) };
  },
);
