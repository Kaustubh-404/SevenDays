// GET /api/calendar/<nodeId>.ics — the curse reminder file for your own node (FR-TAPE-009, §13.8). No names.
import { buildCurseIcs, safeTimeZone } from "@sd/chain-core";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { siteUrl } from "@/lib/server/env";
import { loadNode } from "@/lib/server/curse";

export const GET = route<undefined, undefined, { file: string }>(
  { name: "calendar", auth: "player", limits: ({ playerId }) => [per.hour(`ics:p:${playerId}`, 10)] },
  async (c) => {
    const m = /^([0-9a-f-]{36})\.ics$/i.exec(c.params.file);
    if (!m?.[1]) return fail("not_found");
    const row = await loadNode(m[1]);
    if (!row || row.player_id !== c.playerId) return fail("not_found");
    const { data: player } = await db().from("players").select("tz").eq("id", c.playerId).maybeSingle();
    const { data: prof } = await db().from("profiles").select("tz").eq("player_id", c.playerId).maybeSingle();
    const tz = safeTimeZone((prof as { tz: string | null } | null)?.tz ?? (player as { tz: string | null } | null)?.tz ?? null);
    const windowStart = new Date(new Date(row.deadline_at).getTime() - 7 * 86400_000);
    const ics = buildCurseIcs({
      nodeId: row.id,
      rewindsUsed: row.rewinds_used === 1 ? 1 : 0,
      windowStart,
      tz,
      siteUrl: siteUrl(),
      now: c.now,
    });
    return new Response(ics, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'attachment; filename="seven-days-tape.ics"',
        "Cache-Control": "no-store",
      },
    });
  },
);
