// POST /api/ghost-link/verify — the ghost responds (FR-GHOST-003…006, FR-GHOST-009, FR-BOND-006/007, §10.5.4).
import { randomUUID } from "node:crypto";
import { checkGhostJoin, createNode } from "@sd/chain-core";
import { GhostLinkVerifyRequest, type GhostResponse } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { ensurePlayer, getProfile } from "@/lib/server/auth";
import { tokenHash } from "@/lib/server/tokens";
import {
  activeNodeOf, fullNodeDto, loadNode, logEvent, NODE_COLS, pathPlayerIds, replayIfSeen, rowToRecord,
  type NodeRow,
} from "@/lib/server/curse";
import { hasProfile, isBlockedEither, upsertBond, whisper } from "@/lib/server/social";

const RANK: Record<GhostResponse, number> = { none: 0, not_now: 1, heart: 2, joined: 3 };

export const POST = route(
  {
    name: "ghost-link.verify",
    auth: "player",
    body: GhostLinkVerifyRequest,
    limits: ({ ip }) => [per.hour(`verify:ip:${ip}`, 20)],
  },
  async (c) => {
    const b = c.body;
    const replay = await replayIfSeen(c.playerId, b.clientEventId);
    if (replay) return replay;
    const hash = await tokenHash(b.token);
    const { data: link } = await db()
      .from("ghost_links")
      .select("id, node_id, verified_at, response, expires_at, revoked_at, joined_node_id")
      .eq("token_hash", hash)
      .maybeSingle();
    if (!link) return fail("not_found");
    if (link.revoked_at || new Date(link.expires_at as string) <= c.now) return fail("link_expired");
    const sender = await loadNode(link.node_id as string);
    if (!sender) return fail("not_found");
    if (sender.player_id === c.playerId) return fail("self_claim");

    const current = link.response as GhostResponse;
    // Strongest response wins; not_now never overwrites heart/joined (FR-GHOST-009).
    let next: GhostResponse = current;
    if (b.response === "joined") next = "joined";
    else if (b.response === "heart" && RANK[current] < RANK.heart) next = "heart";
    else if (b.response === "not_now" && current === "none") next = "not_now";

    let bondId: string | null = null;
    let bondStatus: "active" | "pending" | null = null;
    let node = null;

    if (b.response === "joined") {
      if (!b.ageOk) return fail("age_required");
      const me = await getProfile(c.playerId);
      if (!me) return fail("handle_required");
      await ensurePlayer(c.playerId, { ageOk: true });
      if (!(await isBlockedEither(c.playerId, sender.player_id))) {
        const senderHasHaunt = await hasProfile(sender.player_id);
        const bond = await upsertBond(c.playerId, sender.player_id, {
          origin: "ghost_link",
          requestedBy: c.playerId,
          status: senderHasHaunt ? "active" : "pending",
          autoAccept: !senderHasHaunt,
        });
        bondId = bond.id;
        bondStatus = bond.status === "active" ? "active" : "pending";
      }
      if (b.startCurse && !link.joined_node_id) {
        const active = await activeNodeOf(c.playerId);
        const code = checkGhostJoin({
          linkExpiresAt: new Date(link.expires_at as string),
          senderPlayerId: sender.player_id,
          joinerId: c.playerId,
          joinerHasActive: active !== null,
          ancestorPlayerIds: await pathPlayerIds(sender),
          now: c.now,
        });
        if (!code) {
          const id = randomUUID();
          const made = createNode({ kind: "ghost", id, playerId: c.playerId, parent: rowToRecord(sender), now: c.now });
          if (made.ok) {
            const { data: inserted, error } = await db()
              .from("nodes")
              .insert({
                id,
                player_id: c.playerId,
                parent_id: sender.id,
                root_id: sender.root_id,
                edge: "ghost",
                depth: 0,
                path: "x",
                state: "received",
                cursed_at: made.state.cursedAt.toISOString(),
                deadline_at: made.state.deadlineAt.toISOString(),
                is_demo: sender.is_demo,
              })
              .select(NODE_COLS)
              .single();
            if (!error && inserted) {
              node = await fullNodeDto(inserted as unknown as NodeRow);
              await db().from("ghost_links").update({ joined_node_id: id }).eq("id", link.id);
            }
          }
        }
      }
    }

    await db()
      .from("ghost_links")
      .update({
        verified_at: (link.verified_at as string | null) ?? c.now.toISOString(),
        response: next,
        ...(b.response === "joined" ? { joined_player_id: c.playerId } : {}),
      })
      .eq("id", link.id);

    if (next !== current && (next === "heart" || next === "joined")) {
      // In-app only, to the sender, when they have a Haunt (FR-GHOST-004). "Not now" is never reported.
      if (await hasProfile(sender.player_id)) {
        await whisper(sender.player_id, "ghost_lit", {
          ref: sender.id,
          payload: { response: next },
          bucket: `${link.id}:${next}`,
        });
      }
    }

    const out = { ok: true as const, response: next, bondId, bondStatus, node };
    // One funnel event per tap, carrying the clientEventId for idempotent replays (FR-CURSE-020).
    const type = b.response === "heart" ? "ghost_heart" : b.response === "not_now" ? "ghost_not_now"
      : b.response === "joined" ? "ghost_joined" : "ghost_verified";
    await logEvent(type, { playerId: c.playerId, nodeId: sender.id, clientEventId: b.clientEventId, result: out, isDemo: sender.is_demo });
    return out;
  },
);
