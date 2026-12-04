// POST /api/summons/[id]/vote — upsert votes; auto-confirm the earliest all-yes option (FR-SUMMON-003/004).
import { SummonVoteRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail, pgErrorCode } from "@/lib/server/errors";
import { bondBetween, bondEvent } from "@/lib/server/social";
import { onConfirmed, oneSummon } from "@/lib/server/summons";

export const POST = route<import("zod").infer<typeof SummonVoteRequest>, undefined, { id: string }>(
  { name: "summons.vote", auth: "handle", body: SummonVoteRequest, limits: ({ playerId }) => [per.hour(`svote:p:${playerId}`, 60)] },
  async (c) => {
    const before = await oneSummon(c.params.id, c.playerId, c.now);
    if (!before) return fail("not_found");
    if (before.status === "expired") return fail("summon_expired");
    if (before.status !== "open") return fail("already_confirmed");
    const { data, error } = await db().rpc("cast_votes", { p_summon: c.params.id, p_voter: c.playerId, p_votes: c.body.votes });
    if (error) return fail(pgErrorCode(error) ?? "internal");
    const res = data as { error?: "not_found" | "invalid_request"; confirmed?: boolean };
    if (res.error) return fail(res.error);
    const { data: s } = await db().from("summons").select("creator_id").eq("id", c.params.id).single();
    const creator = (s as { creator_id: string }).creator_id;
    if (creator !== c.playerId) {
      const bond = await bondBetween(creator, c.playerId);
      if (bond?.status === "active") await bondEvent(bond.id, "summon_vote", `${c.params.id}:${c.playerId}`, c.playerId, c.now);
    }
    if (res.confirmed) await onConfirmed(c.params.id, c.playerId, c.now);
    return { summon: await oneSummon(c.params.id, c.playerId, c.now) };
  },
);
