// POST /api/events [public] — whitelisted client analytics only: tape_opened, bot_game, demo_complete
// (FR-ENGINE-010, FR-PRIV-005; spec-decisions #4). No ids, no text.
import { ClientEventRequest } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { logEvent } from "@/lib/server/curse";

export const POST = route(
  { name: "events", auth: "public", body: ClientEventRequest, limits: ({ ip }) => [per.hour(`events:ip:${ip}`, 120)] },
  async (c) => {
    await logEvent(c.body.type, { meta: c.body.meta, isDemo: c.body.type !== "tape_opened" });
    return { ok: true };
  },
);
