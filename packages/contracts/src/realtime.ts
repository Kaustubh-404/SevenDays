// Realtime message schemas (§13.6).
import { z } from "zod";
import { Uuid } from "./common";
import { RoomStatus, WhisperKind } from "./enums";
import { SpreadNode, StatsDto } from "./curse";

export const SPREAD_TOPIC = "spread";
export const roomTopic = (roomId: string) => `room:${roomId}`;
export const userTopic = (playerId: string) => `user:${playerId}`;

export const NodeAddedMsg = SpreadNode;
export const NodeUpdatedMsg = z.object({
  id: z.string().length(10),
  s: SpreadNode.shape.s,
  lt: z.number().int().nullable(),
  rp: SpreadNode.shape.rp,
  v: SpreadNode.shape.v,
});
export type NodeUpdatedMsg = z.infer<typeof NodeUpdatedMsg>;
/** Stats broadcast uses the DB row shape (snake_case); clients map it with `statsFromRow`. */
export const StatsMsg = z.record(z.string(), z.union([z.number(), z.string()]));
export const StateChangedMsg = z.object({
  roomId: Uuid,
  version: z.number().int(),
  status: RoomStatus,
  turnSeat: z.union([z.literal(0), z.literal(1)]).nullable(),
});
export type StateChangedMsg = z.infer<typeof StateChangedMsg>;
export const WhisperNewMsg = z.object({ id: Uuid, kind: WhisperKind });
export const PresenceMsg = z.object({ seat: z.union([z.literal(0), z.literal(1)]), ready: z.boolean() });
export const DialMsg = z.object({
  seat: z.union([z.literal(0), z.literal(1)]),
  value: z.number().min(-1).max(1),
  seq: z.number().int(),
});
export const LockedMsg = z.object({ tape: z.number().int().min(1).max(3) });
export const QuickChatMsg = z.object({ seat: z.union([z.literal(0), z.literal(1)]), icon: z.enum(["left", "right", "stop"]) });

export function statsFromRow(row: Record<string, unknown>): z.infer<typeof StatsDto> {
  const n = (k: string) => Number(row[k] ?? 0);
  const repliesSelf = n("replies_self");
  const repliesVerified = n("replies_verified");
  return {
    cursed: n("cursed"),
    passed: n("passed"),
    reachedOut: n("reached_out"),
    verified: n("verified"),
    repliesSelf,
    repliesVerified,
    replies: repliesSelf + repliesVerified,
    ghostsJoined: n("ghosts_joined"),
    lifted: n("lifted"),
    maxDepth: n("max_depth"),
    bonds: n("bonds"),
    gamesFinished: n("games_finished"),
    cities: n("cities"),
    updatedAt: String(row["updated_at"] ?? new Date(0).toISOString()),
  };
}
