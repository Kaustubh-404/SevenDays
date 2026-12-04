// POST /api/summons/[id]/cancel — creator only; members get an in-app note (FR-SUMMON-009).
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { whisper } from "@/lib/server/social";
import { loadSummons } from "@/lib/server/summons";

export const POST = route<undefined, undefined, { id: string }>(
  { name: "summons.cancel", auth: "handle", limits: ({ playerId }) => [per.hour(`scancel:p:${playerId}`, 60)] },
  async (c) => {
    const [item] = await loadSummons([c.params.id]);
    if (!item || !item.members.some((m) => m.player_id === c.playerId)) return fail("not_found");
    if (item.row.creator_id !== c.playerId) return fail("forbidden");
    if (item.row.status !== "open") return { ok: true };
    await db().from("summons").update({ status: "cancelled", cancelled_at: c.now.toISOString() }).eq("id", item.row.id).eq("status", "open");
    for (const m of item.members) {
      if (m.player_id !== c.playerId) {
        await whisper(m.player_id, "summon_new", { actor: c.playerId, ref: item.row.id, payload: { cancelled: true }, bucket: "cancelled" });
      }
    }
    return { ok: true };
  },
);
