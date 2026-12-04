// POST /api/rooms/[id]/abandon — end the room (FR-ENGINE-011). The other side gets no whisper (avoids guilt).
import { reduceRoom } from "@sd/games";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { fail } from "@/lib/server/errors";
import { isWiped, loadRoom, seatOf, writeRoom } from "@/lib/server/rooms";

export const POST = route<undefined, undefined, { id: string }>(
  { name: "rooms.abandon", auth: "player", limits: ({ playerId }) => [per.hour(`abandon:p:${playerId}`, 30)] },
  async (c) => {
    const loaded = await loadRoom(c.params.id);
    if (!loaded) return fail("not_found");
    const seat = seatOf(loaded.members, c.playerId);
    if (seat === null) return fail("not_room_member");
    if (isWiped(loaded.room)) return { ok: true };
    const res = reduceRoom(loaded.room.state as never, { type: "abandon", seat }, { now: c.now, seed: loaded.room.id });
    if (!res.ok) return res.code === "illegal_move" ? { ok: true } : fail(res.code);
    await writeRoom(loaded.room, res.state, c.now);
    return { ok: true };
  },
);
