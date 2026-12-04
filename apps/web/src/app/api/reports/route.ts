// POST /api/reports — report a profile (by handle), Polaroid, room, summon or node (FR-SAFE-005, §8.10). One per
// reporter per target; thresholds run in trg_reports_thresholds. The note is visible only to the team.
import { ReportRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { ensurePlayer } from "@/lib/server/auth";
import { logEvent } from "@/lib/server/curse";
import { profileByHandle } from "@/lib/server/people";

export const POST = route(
  { name: "reports", auth: "player", body: ReportRequest, limits: ({ playerId }) => [per.day(`reports:p:${playerId}`, 20)] },
  async (c) => {
    const b = c.body;
    let targetId = b.targetId ?? null;
    if (b.targetType === "profile") {
      const p = await profileByHandle(b.handle ?? "");
      if (!p) return fail("not_found");
      targetId = p.player_id;
    }
    if (!targetId) return fail("invalid_request");
    await ensurePlayer(c.playerId);
    await db().from("reports").upsert(
      { reporter_id: c.playerId, target_type: b.targetType, target_id: targetId, reason: b.reason, note: b.note ?? null },
      { onConflict: "reporter_id,target_type,target_id", ignoreDuplicates: true },
    );
    await logEvent("report_filed", { playerId: c.playerId });
    return { ok: true };
  },
);
