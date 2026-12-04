// @sd/copy: every user-facing string (en, hinglish, hi), banned lists, the AI opener validator and template
// deck, share-text builders and the frozen opener prompt. Pure: no React, Next, Supabase or node:* imports.
import type { CandleState, Lang, SummonKind, WhisperKind, WhisperPayload } from "@sd/contracts";
import { t } from "./translate";
import type { CopyId, CopyVars } from "./translate";

export { en } from "./strings.en";
export { hinglish } from "./strings.hinglish";
export { hi } from "./strings.hi";
export { COPY, COPY_IDS, interpolate, isCopyId, t } from "./translate";
export type { CopyId, CopyVars } from "./translate";
export * from "./banned";
export * from "./templates";
export * from "./opener-validator";
export * from "./share-text";
export * from "./draft-limiter";
export * from "./prompt";

/** Language chip labels (CP-AI-02). */
export const LANG_LABEL: Readonly<Record<Lang, string>> = {
  en: "English",
  hinglish: "Hinglish",
  hi: "हिन्दी",
};

// ── Language suggestion ─────────────────────────────────────────────────────────────────────────────────────

const INDIAN_LANGS = new Set([
  "hi",
  "mr",
  "bn",
  "ta",
  "te",
  "kn",
  "ml",
  "gu",
  "pa",
  "or",
  "as",
  "ur",
  "ne",
  "kok",
  "sa",
]);
const INDIA_TZ = new Set(["Asia/Kolkata", "Asia/Calcutta"]);

export interface LangSuggestion {
  /** The UI language to start in. Always English: the user picks Hinglish or Hindi themselves. */
  readonly ui: "en";
  /** Offer this toggle prominently (null = nothing to suggest). Never switch automatically. */
  readonly suggestion: "hinglish" | null;
  /** True when the browser asks for Hindi, so the हिन्दी chip can be shown next to Hinglish. */
  readonly offerHindi: boolean;
}

/**
 * Heuristic language suggestion from `navigator.languages` and the IANA time zone. India signals (an Indian
 * timezone, a `-IN` region, or an Indian language) suggest the Hinglish toggle; the UI still starts in English.
 */
export function detectLang(
  navigatorLanguages: readonly string[],
  tz?: string | null,
): LangSuggestion {
  const tags = navigatorLanguages.map((l) => l.trim().toLowerCase()).filter((l) => l.length > 0);
  const india =
    (tz !== undefined && tz !== null && INDIA_TZ.has(tz)) ||
    tags.some((tag) => {
      const [primary, ...rest] = tag.split(/[-_]/);
      return INDIAN_LANGS.has(primary ?? "") || rest.includes("in");
    });
  const offerHindi = tags.some(
    (tag) => tag === "hi" || tag.startsWith("hi-") || tag.startsWith("hi_"),
  );
  return { ui: "en", suggestion: india ? "hinglish" : null, offerHindi };
}

// ── IDs for enum-driven strings ─────────────────────────────────────────────────────────────────────────────

export const CANDLE_LINE: Readonly<Record<CandleState, CopyId>> = {
  lit: "CP-CANDLE-line_lit",
  flickering: "CP-CANDLE-line_flickering",
  embers: "CP-CANDLE-line_embers",
  ghosting: "CP-CANDLE-line_ghosting",
};
export const CANDLE_LABEL: Readonly<Record<CandleState, CopyId>> = {
  lit: "CP-CANDLE-state_lit",
  flickering: "CP-CANDLE-state_flickering",
  embers: "CP-CANDLE-state_embers",
  ghosting: "CP-CANDLE-state_ghosting",
};
/** §17.12 "candle state" lines shown on cards (CP-CANDLE-01…04). */
export const CANDLE_CARD: Readonly<Record<CandleState, CopyId>> = {
  lit: "CP-CANDLE-01",
  flickering: "CP-CANDLE-02",
  embers: "CP-CANDLE-03",
  ghosting: "CP-CANDLE-04",
};
export const SUMMON_KIND_LABEL: Readonly<Record<SummonKind, CopyId>> = {
  call: "CP-SUMMON-kind_call",
  meet: "CP-SUMMON-kind_meet",
  game_night: "CP-SUMMON-kind_game_night",
  watch: "CP-SUMMON-kind_watch",
};

/** The base rendering of each whisper kind (§8.7). */
export const WHISPER_COPY: Readonly<Record<WhisperKind, CopyId>> = {
  bond_request: "CP-WHISPER-bond_request",
  bond_formed: "CP-WHISPER-bond_formed",
  your_turn: "CP-WHISPER-your_turn",
  game_finished: "CP-WHISPER-game_finished",
  polaroid_tagged: "CP-WHISPER-polaroid_tagged",
  reaction: "CP-WHISPER-reaction",
  summon_new: "CP-WHISPER-summon_new",
  summon_confirmed: "CP-WHISPER-summon_confirmed",
  candle_flickering: "CP-WHISPER-candle_flickering",
  curse_reminder: "CP-WHISPER-curse_reminder",
  ghost_lit: "CP-WHISPER-ghost_lit",
};

/** Picks the copy ID for a whisper, honouring its whitelisted payload (docs/spec-decisions.md #7). */
export function whisperCopyId(kind: WhisperKind, payload: WhisperPayload = {}): CopyId {
  switch (kind) {
    case "summon_new":
      if (payload.cancelled === true) return "CP-WHISPER-summon_new_cancelled";
      if (payload.rise !== undefined) return "CP-WHISPER-summon_new_risen";
      return WHISPER_COPY.summon_new;
    case "reaction":
      return payload.count !== undefined && payload.count > 1
        ? "CP-WHISPER-reaction_batched"
        : WHISPER_COPY.reaction;
    case "curse_reminder":
      if (payload.lapsed === true) return "CP-WHISPER-curse_reminder_lapsed";
      if (payload.day === 1) return "CP-REMIND-d1";
      if (payload.day === 3) return "CP-REMIND-d3";
      if (payload.day === 6) return "CP-REMIND-d6";
      return WHISPER_COPY.curse_reminder;
    case "ghost_lit":
      return payload.response === "joined" ? "CP-WHISPER-ghost_lit_joined" : WHISPER_COPY.ghost_lit;
    default:
      return WHISPER_COPY[kind];
  }
}

/**
 * Renders a whisper on the device. `vars` supplies `handle`, `game`, `title`, `date` from the whisper's
 * references; for batched reactions `{count}` is "others" (payload.count − 1).
 */
export function whisperText(
  kind: WhisperKind,
  payload: WhisperPayload,
  lang: Lang,
  vars: CopyVars = {},
): string {
  const extra: Record<string, string | number> = {};
  if (kind === "reaction" && payload.count !== undefined)
    extra["count"] = Math.max(1, payload.count - 1);
  return t(whisperCopyId(kind, payload), lang, { ...extra, ...vars });
}

/** Since We Last Spoke result line for (my points, their points), each 0–2 (§9.3 rule 4). */
export function swlsResultId(mine: number, theirs: number): CopyId {
  if (mine > theirs) return "CP-GAME-swls_win";
  if (mine < theirs) return "CP-GAME-swls_lose";
  return "CP-GAME-swls_tie";
}

/** Remember When result line for the number of pairs in sync (§9.5 rule 6). */
export function rwResultId(inSync: number): CopyId {
  if (inSync >= 3) return "CP-GAME-rw_3";
  if (inSync === 2) return "CP-GAME-rw_2";
  if (inSync === 1) return "CP-GAME-rw_1";
  return "CP-GAME-rw_0";
}

/** Trick or Treat verdict from the final trust meter (§9.6). */
export function totVerdictId(trust: number): CopyId {
  if (trust >= 80) return "CP-GAME-tot_high";
  if (trust >= 50) return "CP-GAME-tot_mid";
  if (trust >= 20) return "CP-GAME-tot_low";
  return "CP-GAME-tot_none";
}

// ── OSD lines (guard G2: ≤ 32 characters) ───────────────────────────────────────────────────────────────────

/**
 * Strings rendered in the VT323 OSD font (OSD bar, counters, timecodes, stats rail; §17.5). Guard G2 limits
 * them to 32 characters with realistic values filled in (`OSD_SAMPLE_VARS`). The tape's caption cards and the
 * day-7 headline are set in large type on their own card, not in the OSD bar, so they are not in this list
 * (the spec's own Hinglish CP-TAPE-04 is 39 characters).
 */
export const OSD_IDS: readonly CopyId[] = [
  "CP-CURSE-02",
  "CP-CURSE-11",
  "CP-CURSE-18",
  "CP-CURSE-osd_lifted",
  "CP-HOME-loading",
  "CP-SPREAD-01",
  "CP-SPREAD-loading",
  "CP-SPREAD-rewind",
  "CP-TAPE-osd_play",
  "CP-TAPE-og_hands",
  "CP-WALL-date_stamp",
  "CP-STAT-cursed",
  "CP-STAT-passed",
  "CP-STAT-reached_out",
  "CP-STAT-lifted",
  "CP-STAT-replies_self",
  "CP-STAT-replies_verified",
  "CP-STAT-verified",
  "CP-STAT-ghosts_joined",
  "CP-STAT-bonds",
  "CP-STAT-games_finished",
  "CP-STAT-max_depth",
  "CP-STAT-cities",
];
export const OSD_MAX = 32;
export const OSD_SAMPLE_VARS: CopyVars = {
  n: 3,
  d: 7,
  h: 23,
  counter: "0014",
  depth: 14,
  date: "03 DEC 2026",
};
