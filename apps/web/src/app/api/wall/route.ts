// GET /api/wall?cursor=&author= — friends-only feed: own + active bonds', newest first, 20 per page, signed URLs (1 h),
// no ranking, no counts (FR-WALL-005…007).
import { normaliseHandleInput, WallQuery } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { profileByHandle, visiblePolaroids } from "@/lib/server/people";

export const GET = route(
  { name: "wall", auth: "handle", query: WallQuery, limits: ({ playerId }) => [per.hour(`wall:p:${playerId}`, 240)] },
  async (c) => {
    let authorIds: string[] | undefined;
    if (c.query.author) {
      const p = await profileByHandle(normaliseHandleInput(c.query.author));
      authorIds = p ? [p.player_id] : [];
    }
    return visiblePolaroids(c.playerId, { cursor: c.query.cursor ?? null, ...(authorIds ? { authorIds } : {}) });
  },
);
