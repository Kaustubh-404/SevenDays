// POST /api/curse/root — start your own tape (§6.3 T2, FR-CURSE-008). 1 root per player per 24 h.
import { randomUUID } from "node:crypto";
import { checkRoot, createNode } from "@sd/chain-core";
import { CurseRootRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { ensurePlayer } from "@/lib/server/auth";
import { edgeGeo } from "@/lib/server/geo";
import {
  activeNodeOf, fullNodeDto, logEvent, NODE_COLS, replayIfSeen, rowToRecord, writeNode, type NodeRow,
} from "@/lib/server/curse";

export const POST = route(
  {
    name: "curse.root",
    auth: "player",
    body: CurseRootRequest,
    limits: ({ ip }) => [per.hour(`root:ip:${ip}`, 20)],
  },
  async (c) => {
    const b = c.body;
    if (!b.ageOk) fail("age_required");
    const replay = await replayIfSeen(c.playerId, b.clientEventId);
    if (replay) return replay;

    let active = await activeNodeOf(c.playerId);
    // "Curse a real friend" from /demo (FR-DEMO-005): a still-running demo node (never counted) must not block the
    // real tape, so it is retired silently, as /api/curse/demo does on a replay (spec-decisions #54). The new root is a
    // normal node. The demo may still be advancing that node in the background (pass → warm → summon → lift), so a
    // lost race is retried against the fresh row.
    for (let tries = 0; active?.is_demo && tries < 3; tries++) {
      await writeNode(active, { ...rowToRecord(active), state: "broken", brokenAt: c.now }).catch(() => null);
      active = await activeNodeOf(c.playerId);
    }
    const { data: last } = await db()
      .from("nodes")
      .select("created_at")
      .eq("player_id", c.playerId)
      .eq("edge", "root")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    const code = checkRoot({
      hasActive: active !== null,
      lastRootAt: last ? new Date(last.created_at as string) : null,
      now: c.now,
    });
    if (code) return fail(code);

    const geo = edgeGeo(c.req);
    await ensurePlayer(c.playerId, { ageOk: true, tz: geo.tz, city: geo.city, country: geo.country, cityOptIn: b.cityOptIn });
    const id = randomUUID();
    const made = createNode({ kind: "root", id, playerId: c.playerId, parent: null, now: c.now, orphanRestart: b.fromUsedInvite });
    if (!made.ok) return fail(made.code);
    const n = made.state;
    const { data, error } = await db()
      .from("nodes")
      .insert({
        id,
        player_id: c.playerId,
        parent_id: null,
        root_id: id,
        edge: "root",
        depth: 0,
        path: "x",
        state: n.state,
        cursed_at: n.cursedAt.toISOString(),
        deadline_at: n.deadlineAt.toISOString(),
        city: b.cityOptIn ? geo.city : null,
      })
      .select(NODE_COLS)
      .single();
    if (error) return fail(error.code === "23505" ? "already_cursed" : "internal");
    const out = { node: await fullNodeDto(data as unknown as NodeRow) };
    await logEvent(b.fromUsedInvite ? "orphan_restart" : "root_started", {
      playerId: c.playerId,
      nodeId: id,
      clientEventId: b.clientEventId,
      result: out,
    });
    return out;
  },
);
