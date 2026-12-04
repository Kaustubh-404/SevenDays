// Privacy-safe analytics events (§12.1 event_type, §21.5). `meta` accepts ONLY whitelisted keys with enum or
// boolean values (FR-PRIV-005, P-PRIV-d). No free text, names or handles go anywhere in `events`.
import { z } from "zod";

export const EVENT_TYPES = [
  // §12.1 DDL enum
  "claimed", "root_started", "orphan_restart", "demo_joined", "pass_created", "warmed", "summoned",
  "reached_out", "ghost_replied", "lapsed", "rewound", "broken", "ghost_link_created", "ghost_verified",
  "ghost_joined", "draft_ok", "draft_template", "search", "handle_claimed", "haunt_deleted", "bond_formed",
  "bond_ended", "game_started", "game_finished", "polaroid_posted", "reaction_added", "summon_created",
  "summon_confirmed", "report_filed",
  // additions (docs/spec-decisions.md #4): client analytics and §21.5 names not in the DDL enum
  "tape_opened", "bot_game", "demo_complete", "ghost_heart", "ghost_not_now", "candle_band_up",
  "candle_band_down",
] as const;
export const EventType = z.enum(EVENT_TYPES);
export type EventType = z.infer<typeof EventType>;

export const META_CHANNEL = ["whatsapp", "sms", "copy", "share", "direct"] as const;
export const META_STEP = ["pass_1", "pass_2", "pass_3", "beat_1", "beat_2", "beat_3", "beat_4", "beat_5", "beat_6", "beat_7"] as const;
export const META_GAME_KIND = ["swls", "rw", "coffin", "tot", "track"] as const;

/** The whitelist (FR-PRIV-005). `.strict()` rejects any other key. */
export const EventMeta = z
  .strictObject({
    channel: z.enum(META_CHANNEL).optional(),
    lang: z.enum(["en", "hinglish", "hi"]).optional(),
    game_kind: z.enum(META_GAME_KIND).optional(),
    step: z.enum(META_STEP).optional(),
    found: z.boolean().optional(),
  });
export type EventMeta = z.infer<typeof EventMeta>;
export const EVENT_META_KEYS = ["channel", "lang", "game_kind", "step", "found"] as const;

/** Events a browser may report directly through POST /api/events (no auth needed, rate limited). */
export const CLIENT_EVENT_TYPES = ["tape_opened", "bot_game", "demo_complete"] as const;
export const ClientEventRequest = z.strictObject({
  type: z.enum(CLIENT_EVENT_TYPES),
  meta: EventMeta.default({}),
});
export type ClientEventRequest = z.infer<typeof ClientEventRequest>;
