// POST /api/rooms/[id]/nudge — mark a WhatsApp nudge for a stuck sealed round (once per 24 h; §9.1 timeouts).
import { canNudge, type RoomState } from "@sd/games";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { isWiped, loadRoom, seatOf } from "@/lib/server/rooms";

export const POST = route<undefined, undefined, { id: string }>(
  { name: "rooms.nudge", auth: "player", limits: ({ playerId }) => [per.hour(`nudge:p:${playerId}`, 30)] },
  async (c) => {
    const loaded = await loadRoom(c.params.id);
    if (!loaded) return fail("not_found");
    const seat = seatOf(loaded.members, c.playerId);
    if (seat === null) return fail("not_room_member");
    if (isWiped(loaded.room)) return fail("room_expired");
    const last = loaded.room.nudged_at ? new Date(loaded.room.nudged_at) : null;
    if (!canNudge(loaded.room.state as RoomState, seat, c.now, last)) return fail("rate_limited");
    await db().from("rooms").update({ nudged_at: c.now.toISOString() }).eq("id", loaded.room.id);
    return { ok: true };
  },
);
