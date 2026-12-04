// GET /api/haunt/available?handle= — live availability check on /haunt/claim (spec-decisions #6). Rate limited.
import { z } from "zod";
import { validateHandleForClaim } from "@sd/haunt-core";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";

export const GET = route(
  {
    name: "haunt.available",
    auth: "player",
    query: z.strictObject({ handle: z.string().max(40) }),
    limits: ({ playerId }) => [per.min(`avail:p:${playerId}`, 30), per.hour(`avail:ph:${playerId}`, 120)],
  },
  async (c) => {
    const v = validateHandleForClaim(c.query.handle);
    if (!v.ok) return { available: false, reason: v.reason === "reserved" ? "reserved" : "invalid" };
    const { data } = await db()
      .from("profiles")
      .select("player_id")
      .or(`handle.eq.${v.handle},previous_handle.eq.${v.handle}`)
      .limit(1);
    const mine = (data ?? []).some((r) => (r as { player_id: string }).player_id === c.playerId);
    return { available: (data ?? []).length === 0 || mine, reason: (data ?? []).length === 0 || mine ? null : "taken" };
  },
);
