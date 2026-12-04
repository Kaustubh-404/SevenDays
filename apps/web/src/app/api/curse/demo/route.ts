// POST /api/curse/demo — join the demo reel via the multi-use demo invite (§6.3 T3, FR-DEMO-002).
// The raw DEMO_INVITE_TOKEN never reaches the browser; the invite row is created lazily if missing.
import { CurseDemoRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { ensurePlayer } from "@/lib/server/auth";
import { DEMO_ROOT_NODE_ID, env } from "@/lib/server/env";
import { tokenHash } from "@/lib/server/tokens";
import { activeNodeOf, fullNodeDto, loadNode, replayIfSeen, storeResult, writeNode, rowToRecord } from "@/lib/server/curse";

async function demoInviteHash(): Promise<string> {
  const token = env().DEMO_INVITE_TOKEN;
  if (!token) return fail("internal");
  const hash = await tokenHash(token);
  await db()
    .from("invites")
    .upsert(
      {
        token_hash: hash,
        from_node_id: DEMO_ROOT_NODE_ID,
        kind: "demo",
        max_claims: 1_000_000,
        expires_at: new Date(Date.now() + 365 * 86400_000).toISOString(),
      },
      { onConflict: "token_hash", ignoreDuplicates: true },
    );
  return hash;
}

export const POST = route(
  {
    name: "curse.demo",
    auth: "player",
    body: CurseDemoRequest,
    limits: ({ ip }) => [per.hour(`demo:ip:${ip}`, 20)],
  },
  async (c) => {
    if (!c.body.ageOk) fail("age_required");
    const replay = await replayIfSeen(c.playerId, c.body.clientEventId);
    if (replay) return replay;
    await ensurePlayer(c.playerId, { ageOk: true });
    // A visitor's earlier, still-running demo node is retired silently so the demo can be replayed.
    const active = await activeNodeOf(c.playerId);
    if (active?.is_demo) {
      await writeNode(active, { ...rowToRecord(active), state: "broken", brokenAt: c.now });
    }
    const hash = await demoInviteHash();
    const { data, error } = await db().rpc("claim_invite", {
      p_token_hash: hash,
      p_claimer: c.playerId,
      p_now: c.now.toISOString(),
      p_client_event_id: c.body.clientEventId,
      p_city: null,
    });
    if (error) return fail("internal");
    const res = data as { error?: "already_claimed" | "already_cursed"; node?: { id: string } };
    if (res.error) return fail(res.error);
    const row = await loadNode(res.node!.id);
    const out = { node: await fullNodeDto(row!) };
    await storeResult(c.playerId, c.body.clientEventId, out);
    return out;
  },
);
