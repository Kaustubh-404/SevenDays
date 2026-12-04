// POST /api/curse/advance — warm / summon / reached_out / ghost_replied / break (§6.3 T4–T10, T13).
import { nodeReducer, type NodeEvent } from "@sd/chain-core";
import { CurseAdvanceRequest, type EventType } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { fullNodeDto, loadOwnedNode, logEvent, replayIfSeen, rowToRecord, writeNode } from "@/lib/server/curse";

const EVENT_TYPE: Record<string, EventType> = {
  warm: "warmed",
  summon: "summoned",
  reached_out: "reached_out",
  ghost_replied: "ghost_replied",
  break: "broken",
};

export const POST = route(
  {
    name: "curse.advance",
    auth: "player",
    body: CurseAdvanceRequest,
    limits: ({ playerId }) => [per.hour(`advance:p:${playerId}`, 60)],
  },
  async (c) => {
    const b = c.body;
    const replay = await replayIfSeen(c.playerId, b.clientEventId);
    if (replay) return replay;
    const row = await loadOwnedNode(b.nodeId, c.playerId);
    const event: NodeEvent =
      b.event === "ghost_replied" ? { type: "ghost_replied", value: b.value! } : ({ type: b.event } as NodeEvent);
    const res = nodeReducer(rowToRecord(row), event, { now: c.now, actor: c.playerId });
    if (!res.ok) return fail(res.code);
    const updated = await writeNode(row, res.state);
    if (b.event === "ghost_replied") {
      await db().from("nodes").update({ ghost_replied_at: c.now.toISOString() }).eq("id", row.id);
    }
    if (b.event === "break") {
      // T13: revoke the node's open invites and ghost links. Nobody is ever told (FR-CURSE-019).
      await db().from("invites").update({ status: "revoked" }).eq("from_node_id", row.id).eq("status", "open");
      await db().from("ghost_links").update({ revoked_at: c.now.toISOString() }).eq("node_id", row.id).is("revoked_at", null);
    }
    const out = { node: await fullNodeDto(updated) };
    await logEvent(EVENT_TYPE[b.event]!, {
      playerId: c.playerId,
      nodeId: row.id,
      clientEventId: b.clientEventId,
      result: out,
      isDemo: row.is_demo,
    });
    return out;
  },
);
