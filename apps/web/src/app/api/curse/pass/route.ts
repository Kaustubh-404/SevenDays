// POST /api/curse/pass — create one pass link (§6.3 pass window, FR-CURSE-009/010, FR-LINK-001/006/010).
import { recordPass } from "@sd/chain-core";
import { CursePassRequest, PASS_INVITE_TTL_MS } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail, pgErrorCode } from "@/lib/server/errors";
import { mintLink } from "@/lib/server/tokens";
import { loadOwnedNode, logEvent, replayIfSeen, rowToRecord } from "@/lib/server/curse";

export const POST = route(
  {
    name: "curse.pass",
    auth: "player",
    body: CursePassRequest,
    limits: ({ playerId }) => [per.hour(`pass:p:${playerId}`, 10)],
  },
  async (c) => {
    const b = c.body;
    const replay = await replayIfSeen(c.playerId, b.clientEventId);
    if (replay) return replay;
    const row = await loadOwnedNode(b.nodeId, c.playerId);
    const res = recordPass(rowToRecord(row));
    if (!res.ok) return fail(res.code);

    const link = await mintLink("t", c.playerId, b.clientEventId);
    const expiresAt = new Date(c.now.getTime() + PASS_INVITE_TTL_MS);
    const { data, error } = await db()
      .from("invites")
      .insert({
        token_hash: link.hash,
        from_node_id: row.id,
        kind: "pass",
        max_claims: 1,
        client_ref: b.clientEventId,
        expires_at: expiresAt.toISOString(),
      })
      .select("id")
      .single();
    if (error) return fail(pgErrorCode(error) ?? "internal");
    const passNumber = res.state.passesUsed;
    const out = {
      inviteId: (data as { id: string }).id,
      url: link.url,
      passNumber,
      passesLeft: 3 - passNumber,
      expiresAt: expiresAt.toISOString(),
    };
    const step = passNumber === 1 ? "pass_1" : passNumber === 2 ? "pass_2" : "pass_3";
    await logEvent("pass_created", {
      playerId: c.playerId,
      nodeId: row.id,
      clientEventId: b.clientEventId,
      result: out,
      meta: { step },
      isDemo: row.is_demo,
    });
    return out;
  },
);
