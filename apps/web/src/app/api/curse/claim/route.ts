// POST /api/curse/claim — claim a pass invite and start a curse (§6.3 T1, §10.5.1, FR-CURSE-001…007, FR-CURSE-020).
import { checkClaim } from "@sd/chain-core";
import { CurseClaimRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { ensurePlayer } from "@/lib/server/auth";
import { edgeGeo } from "@/lib/server/geo";
import { tokenHash } from "@/lib/server/tokens";
import {
  activeNodeOf, fullNodeDto, loadNode, pathPlayerIds, replayIfSeen, storeResult, type NodeRow,
} from "@/lib/server/curse";

export const POST = route(
  {
    name: "curse.claim",
    auth: "player",
    body: CurseClaimRequest,
    limits: ({ playerId, ip }) => [per.min(`claim:ip:${ip}`, 10), per.hour(`claim:p:${playerId}`, 10)],
  },
  async (c) => {
    const b = c.body;
    if (!b.ageOk) fail("age_required");
    const replay = await replayIfSeen(c.playerId, b.clientEventId);
    if (replay) return replay;

    const hash = await tokenHash(b.token);
    const { data: inv } = await db()
      .from("invites")
      .select("id, kind, status, claims, max_claims, expires_at, from_node_id")
      .eq("token_hash", hash)
      .maybeSingle();
    // Unknown, demo and dead tokens look the same (never reveal whether a token existed).
    if (!inv || inv.kind !== "pass" || !inv.from_node_id) return fail("invite_expired");
    const parent = await loadNode(inv.from_node_id as string);
    if (!parent) return fail("invite_expired");

    const active = await activeNodeOf(c.playerId);
    const code = checkClaim({
      invite: {
        kind: inv.kind,
        status: inv.status,
        claims: inv.claims,
        maxClaims: inv.max_claims,
        expiresAt: new Date(inv.expires_at as string),
        creatorPlayerId: parent.player_id,
      },
      claimerId: c.playerId,
      claimerHasActive: active !== null,
      ancestorPlayerIds: await pathPlayerIds(parent),
      now: c.now,
    });
    if (code) return fail(code); // illegal_transition = ancestor: the client offers a fresh root (FR-CURSE-007)

    const geo = edgeGeo(c.req);
    await ensurePlayer(c.playerId, {
      ageOk: true,
      tz: geo.tz,
      city: geo.city,
      country: geo.country,
      cityOptIn: b.cityOptIn,
    });
    const { data, error } = await db().rpc("claim_invite", {
      p_token_hash: hash,
      p_claimer: c.playerId,
      p_now: c.now.toISOString(),
      p_client_event_id: b.clientEventId,
      p_city: b.cityOptIn ? geo.city : null,
    });
    if (error) {
      const replay2 = await replayIfSeen(c.playerId, b.clientEventId);
      if (replay2) return replay2;
      return fail("internal");
    }
    const res = data as { error?: "already_claimed" | "already_cursed"; node?: { id: string } };
    if (res.error) return fail(res.error);
    const row = (await loadNode(res.node!.id)) as NodeRow;
    const out = { node: await fullNodeDto(row), parent: { depth: parent.depth, city: parent.city } };
    await storeResult(c.playerId, b.clientEventId, out);
    return out;
  },
);
