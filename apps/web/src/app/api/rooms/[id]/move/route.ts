// POST /api/rooms/[id]/move — one move with optimistic concurrency (FR-ENGINE-005, §10.5.5). ≤ 8 KB per move.
import { persistsMoves, reduceRoomAt } from "@sd/games";
import { MOVE_MAX_BYTES, RoomMoveRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { buildProjection, liveState, loadRoom, performGameEffects, seatOf, writeRoom } from "@/lib/server/rooms";

export const POST = route<RoomMoveRequest, undefined, { id: string }>(
  {
    name: "rooms.move",
    auth: "player",
    body: RoomMoveRequest,
    maxBytes: MOVE_MAX_BYTES,
    limits: ({ playerId }) => [per.hour(`move:p:${playerId}`, 600)],
  },
  async (c) => {
    if (!/^[0-9a-f-]{36}$/i.test(c.params.id)) return fail("not_found");
    const loaded = await loadRoom(c.params.id);
    if (!loaded) return fail("not_found");
    const { room, members } = loaded;
    const seat = seatOf(members, c.playerId);
    if (seat === null) return fail("not_room_member");
    // 10 moves/s per room (§15.6)
    const { enforceLimits } = await import("@/lib/server/rate-limit");
    await enforceLimits([{ key: `move:room:${room.id}`, windowSec: 1, max: 10 }]);
    const state = liveState(room);
    const res = reduceRoomAt(state, c.body.version, { type: "move", seat, move: c.body.move }, { now: c.now, seed: room.id });
    if (!res.ok) return fail(res.code);
    const written = await writeRoom(room, res.state, c.now);
    if (persistsMoves(room.kind)) {
      await db().from("room_moves").insert({ room_id: room.id, version: res.state.version, seat, payload: c.body.move });
    }
    await performGameEffects(written, members, res.effects, c.playerId, c.now);
    return buildProjection(written, members, c.playerId, c.now);
  },
);
