// POST /api/curse/rewind — the one free Rewind on a lapsed curse (§6.3 T12, FR-CURSE-016/017).
import { nodeReducer } from "@sd/chain-core";
import { CurseRewindRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { fail } from "@/lib/server/errors";
import {
  activeNodeOf, fullNodeDto, loadOwnedNode, logEvent, replayIfSeen, rowToRecord, writeNode,
} from "@/lib/server/curse";

export const POST = route(
  {
    name: "curse.rewind",
    auth: "player",
    body: CurseRewindRequest,
    limits: ({ playerId }) => [per.hour(`rewind:p:${playerId}`, 10)],
  },
  async (c) => {
    const b = c.body;
    const replay = await replayIfSeen(c.playerId, b.clientEventId);
    if (replay) return replay;
    const row = await loadOwnedNode(b.nodeId, c.playerId);
    const other = await activeNodeOf(c.playerId);
    const res = nodeReducer(
      rowToRecord(row),
      { type: "rewind", hasOtherActive: other !== null && other.id !== row.id },
      { now: c.now, actor: c.playerId },
    );
    if (!res.ok) return fail(res.code);
    const updated = await writeNode(row, res.state);
    const out = { node: await fullNodeDto(updated) };
    await logEvent("rewound", { playerId: c.playerId, nodeId: row.id, clientEventId: b.clientEventId, result: out, isDemo: row.is_demo });
    return out;
  },
);
