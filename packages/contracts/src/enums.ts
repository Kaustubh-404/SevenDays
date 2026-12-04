// Canonical enums (§4.6 naming registry, §12.1 DDL). Every module MUST use these exact values.
import { z } from "zod";

export const NODE_STATES = [
  "received",
  "warmed",
  "summoned",
  "lifted",
  "lapsed",
  "rewound",
  "broken",
] as const;
export const NodeState = z.enum(NODE_STATES);
export type NodeState = z.infer<typeof NodeState>;
/** States that count toward the one-active-curse-per-player rule (FR-CURSE-005). */
export const ACTIVE_NODE_STATES = ["received", "warmed", "summoned", "rewound"] as const satisfies readonly NodeState[];
export const isActiveState = (s: NodeState): boolean =>
  (ACTIVE_NODE_STATES as readonly string[]).includes(s);

export const NODE_EDGES = ["root", "pass", "ghost", "demo"] as const;
export const NodeEdge = z.enum(NODE_EDGES);
export type NodeEdge = z.infer<typeof NodeEdge>;

export const GHOST_REPLIES = ["unknown", "yes", "not_yet", "no"] as const;
export const GhostReply = z.enum(GHOST_REPLIES);
export type GhostReply = z.infer<typeof GhostReply>;

export const INVITE_KINDS = ["pass", "demo", "root"] as const;
export const InviteKind = z.enum(INVITE_KINDS);
export type InviteKind = z.infer<typeof InviteKind>;

export const INVITE_STATUSES = ["open", "claimed", "revoked", "expired"] as const;
export const InviteStatus = z.enum(INVITE_STATUSES);
export type InviteStatus = z.infer<typeof InviteStatus>;

export const GHOST_RESPONSES = ["none", "heart", "joined", "not_now"] as const;
export const GhostResponse = z.enum(GHOST_RESPONSES);
export type GhostResponse = z.infer<typeof GhostResponse>;

export const BOND_STATUSES = ["pending", "active", "ended"] as const;
export const BondStatus = z.enum(BOND_STATUSES);
export type BondStatus = z.infer<typeof BondStatus>;

export const BOND_ORIGINS = ["chain_pass", "ghost_link", "haunt_invite", "handle_request"] as const;
export const BondOrigin = z.enum(BOND_ORIGINS);
export type BondOrigin = z.infer<typeof BondOrigin>;

export const CANDLE_STATES = ["lit", "flickering", "embers", "ghosting"] as const;
export const CandleState = z.enum(CANDLE_STATES);
export type CandleState = z.infer<typeof CandleState>;

export const BOND_EVENT_KINDS = [
  "formed",
  "game_move",
  "game_finished",
  "polaroid_tag",
  "reaction",
  "summon_vote",
  "summon_confirmed",
  "relight",
] as const;
export const BondEventKind = z.enum(BOND_EVENT_KINDS);
export type BondEventKind = z.infer<typeof BondEventKind>;

export const WHISPER_KINDS = [
  "bond_request",
  "bond_formed",
  "your_turn",
  "game_finished",
  "polaroid_tagged",
  "reaction",
  "summon_new",
  "summon_confirmed",
  "candle_flickering",
  "curse_reminder",
  "ghost_lit",
] as const;
export const WhisperKind = z.enum(WHISPER_KINDS);
export type WhisperKind = z.infer<typeof WhisperKind>;

export const REACTION_KINDS = ["candle", "laugh", "boo"] as const;
export const ReactionKind = z.enum(REACTION_KINDS);
export type ReactionKind = z.infer<typeof ReactionKind>;
export const REACTION_EMOJI: Record<ReactionKind, string> = { candle: "🕯", laugh: "😂", boo: "👻" };

export const SUMMON_KINDS = ["call", "meet", "game_night", "watch"] as const;
export const SummonKind = z.enum(SUMMON_KINDS);
export type SummonKind = z.infer<typeof SummonKind>;

export const SUMMON_STATUSES = ["open", "confirmed", "cancelled", "expired"] as const;
export const SummonStatus = z.enum(SUMMON_STATUSES);
export type SummonStatus = z.infer<typeof SummonStatus>;

export const SUMMON_VOTE_VALUES = ["yes", "maybe", "no"] as const;
export const SummonVoteValue = z.enum(SUMMON_VOTE_VALUES);
export type SummonVoteValue = z.infer<typeof SummonVoteValue>;

export const ROOM_KINDS = [
  "since_we_last_spoke",
  "remember_when",
  "coffin_drop",
  "trick_or_treat",
  "tracking",
] as const;
export const RoomKind = z.enum(ROOM_KINDS);
export type RoomKind = z.infer<typeof RoomKind>;

export const ROOM_MODES = ["sealed_rounds", "alternating_turns", "realtime"] as const;
export const RoomMode = z.enum(ROOM_MODES);
export type RoomMode = z.infer<typeof RoomMode>;

/** Mode is derived from kind (§9). */
export const ROOM_MODE_OF: Record<RoomKind, RoomMode> = {
  since_we_last_spoke: "sealed_rounds",
  remember_when: "sealed_rounds",
  coffin_drop: "alternating_turns",
  trick_or_treat: "sealed_rounds",
  tracking: "realtime",
};
/** Catch-up games are end-to-end encrypted (D5, FR-ENGINE-007). */
export const E2E_KINDS = ["since_we_last_spoke", "remember_when"] as const satisfies readonly RoomKind[];
export const isE2EKind = (k: RoomKind): boolean => (E2E_KINDS as readonly string[]).includes(k);
export const QUICK_KINDS = ["coffin_drop", "trick_or_treat"] as const satisfies readonly RoomKind[];
/** Short game codes used in analytics meta (§21.5). */
export const GAME_KIND_CODE: Record<RoomKind, "swls" | "rw" | "coffin" | "tot" | "track"> = {
  since_we_last_spoke: "swls",
  remember_when: "rw",
  coffin_drop: "coffin",
  trick_or_treat: "tot",
  tracking: "track",
};
export const GAME_NAMES: Record<RoomKind, string> = {
  since_we_last_spoke: "Since We Last Spoke",
  remember_when: "Remember When",
  coffin_drop: "Coffin Drop",
  trick_or_treat: "Trick or Treat",
  tracking: "Tracking",
};

export const ROOM_STATUSES = ["waiting", "active", "finished", "abandoned", "expired"] as const;
export const RoomStatus = z.enum(ROOM_STATUSES);
export type RoomStatus = z.infer<typeof RoomStatus>;

export const REPORT_REASONS = [
  "harassment",
  "unwanted_contact",
  "inappropriate_photo",
  "impersonation",
  "other",
] as const;
export const ReportReason = z.enum(REPORT_REASONS);
export type ReportReason = z.infer<typeof ReportReason>;

export const REPORT_TARGETS = ["profile", "polaroid", "room", "summon", "node"] as const;
export const ReportTarget = z.enum(REPORT_TARGETS);
export type ReportTarget = z.infer<typeof ReportTarget>;

export const REPORT_STATUSES = ["open", "actioned", "dismissed"] as const;
export const ReportStatus = z.enum(REPORT_STATUSES);
export type ReportStatus = z.infer<typeof ReportStatus>;

export const AVATAR_KINDS = ["costume", "photo"] as const;
export const AvatarKind = z.enum(AVATAR_KINDS);
export type AvatarKind = z.infer<typeof AvatarKind>;

/** UI and drafting languages. English + Hinglish are P0; Hindi (Devanagari) UI is S, drafts support it. */
export const LANGS = ["en", "hinglish", "hi"] as const;
export const Lang = z.enum(LANGS);
export type Lang = z.infer<typeof Lang>;

export const DECK_LOCALES = ["in", "us", "both"] as const;
export type DeckLocale = (typeof DECK_LOCALES)[number];
