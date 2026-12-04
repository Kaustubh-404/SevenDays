// POST /api/ghost-link/report — "This was unwanted" on /r/[token] (FR-GHOST-007; spec-decisions #10).
// Files reports(target_type='node', reason='unwanted_contact') against the sender's node; the ghost never learns ids.
import { GhostLinkReportRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { tokenHash } from "@/lib/server/tokens";
import { logEvent } from "@/lib/server/curse";
import { ensurePlayer } from "@/lib/server/auth";

export const POST = route(
  {
    name: "ghost-link.report",
    auth: "player",
    body: GhostLinkReportRequest,
    limits: ({ playerId, ip }) => [per.day(`report:p:${playerId}`, 20), per.hour(`report:ip:${ip}`, 20)],
  },
  async (c) => {
    const { data: link } = await db()
      .from("ghost_links")
      .select("node_id")
      .eq("token_hash", await tokenHash(c.body.token))
      .maybeSingle();
    if (!link) return fail("not_found");
    await ensurePlayer(c.playerId);
    await db()
      .from("reports")
      .upsert(
        { reporter_id: c.playerId, target_type: "node", target_id: link.node_id, reason: "unwanted_contact" },
        { onConflict: "reporter_id,target_type,target_id", ignoreDuplicates: true },
      );
    await logEvent("report_filed", { playerId: c.playerId });
    return { ok: true };
  },
);
