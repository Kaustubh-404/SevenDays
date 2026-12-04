// POST /api/ghost-link — create a "remembered" candle link for your node (FR-GHOST-001, FR-GHOST-008).
import { canCreateGhostLink } from "@sd/chain-core";
import { GHOST_LINK_TTL_MS, GHOST_LINKS_DISABLED_MS, GhostLinkCreateRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { mintLink } from "@/lib/server/tokens";
import { linkSummary, loadOwnedNode, logEvent, replayIfSeen, rowToRecord } from "@/lib/server/curse";

/** 2 unwanted_contact reports on any of the player's nodes in the last 30 days disable creation (FR-GHOST-008). */
async function unwantedReports(playerId: string, now: Date): Promise<number> {
  const { data: nodes } = await db().from("nodes").select("id").eq("player_id", playerId);
  const ids = ((nodes ?? []) as { id: string }[]).map((n) => n.id);
  if (ids.length === 0) return 0;
  const { count } = await db()
    .from("reports")
    .select("id", { count: "exact", head: true })
    .eq("target_type", "node")
    .eq("reason", "unwanted_contact")
    .in("target_id", ids)
    .gte("created_at", new Date(now.getTime() - GHOST_LINKS_DISABLED_MS).toISOString());
  return count ?? 0;
}

export const POST = route(
  {
    name: "ghost-link.create",
    auth: "player",
    body: GhostLinkCreateRequest,
    limits: ({ playerId }) => [per.hour(`ghostlink:p:${playerId}`, 10)],
  },
  async (c) => {
    const b = c.body;
    const replay = await replayIfSeen(c.playerId, b.clientEventId);
    if (replay) return replay;
    const row = await loadOwnedNode(b.nodeId, c.playerId);
    const links = await linkSummary(row.id);
    const code = canCreateGhostLink(rowToRecord(row), links.count, await unwantedReports(c.playerId, c.now));
    if (code) return fail(code);
    const link = await mintLink("r", c.playerId, b.clientEventId);
    const expiresAt = new Date(c.now.getTime() + GHOST_LINK_TTL_MS);
    const { data, error } = await db()
      .from("ghost_links")
      .insert({ token_hash: link.hash, node_id: row.id, expires_at: expiresAt.toISOString(), client_ref: b.clientEventId })
      .select("id")
      .single();
    if (error) return fail("internal");
    const out = { url: link.url, expiresAt: expiresAt.toISOString(), linkId: (data as { id: string }).id };
    await logEvent("ghost_link_created", {
      playerId: c.playerId,
      nodeId: row.id,
      clientEventId: b.clientEventId,
      result: out,
      isDemo: row.is_demo,
    });
    return out;
  },
);
