// GET /api/rooms/[id] — the viewer projection (FR-ENGINE-006). `theirs` is null until the round is revealed.
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { fail } from "@/lib/server/errors";
import { buildProjection, loadRoom } from "@/lib/server/rooms";

export const GET = route<undefined, undefined, { id: string }>(
  { name: "rooms.get", auth: "player", limits: ({ playerId }) => [per.hour(`room:get:${playerId}`, 600)] },
  async (c) => {
    if (!/^[0-9a-f-]{36}$/i.test(c.params.id)) return fail("not_found");
    const loaded = await loadRoom(c.params.id);
    if (!loaded) return fail("not_found");
    return buildProjection(loaded.room, loaded.members, c.playerId, c.now);
  },
);
