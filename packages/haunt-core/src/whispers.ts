// Whispers: dedupe keys, deep links and the unread badge
// (§8.7, FR-WHISPER-001…006, P-BOND-g).
//
// Whispers store only ids and a kind; the text is rendered client-side from `packages/copy`.
import type { WhisperKind } from "@sd/contracts";

/** The per-kind bucket inputs of the §8.7 "Dedupe bucket" column. */
export type DedupeInput =
  | { kind: "bond_request"; bondId: string }
  | { kind: "bond_formed"; bondId: string }
  | { kind: "your_turn"; roomId: string; version: number }
  | { kind: "game_finished"; roomId: string }
  | { kind: "polaroid_tagged"; polaroidId: string }
  | { kind: "reaction"; polaroidId: string; at: Date }
  | { kind: "summon_new"; summonId: string; rise: number }
  | { kind: "summon_confirmed"; summonId: string }
  | { kind: "candle_flickering"; bondId: string; entry: number }
  | { kind: "curse_reminder"; nodeId: string; day: 1 | 3 | 6 }
  | { kind: "ghost_lit"; ghostLinkId: string };

/** `YYYY-MM-DDTHH` in UTC — the hour reaction whispers are batched into (§8.8). */
export function utcHour(at: Date): string {
  return at.toISOString().slice(0, 13);
}

/** The subject id (`whispers.ref_id`) a kind is keyed on. */
export function subjectIdOf(input: DedupeInput): string {
  switch (input.kind) {
    case "bond_request":
    case "bond_formed":
    case "candle_flickering":
      return input.bondId;
    case "your_turn":
    case "game_finished":
      return input.roomId;
    case "polaroid_tagged":
    case "reaction":
      return input.polaroidId;
    case "summon_new":
    case "summon_confirmed":
      return input.summonId;
    case "curse_reminder":
      return input.nodeId;
    case "ghost_lit":
      return input.ghostLinkId;
  }
}

/**
 * The extra bucket a kind splits on, per the §8.7 table. `""` means the subject id alone is
 * the bucket, so the whisper fires at most once per recipient per subject.
 */
export function dedupeBucketOf(input: DedupeInput): string {
  switch (input.kind) {
    case "your_turn":
      // room id + version: one nudge per move.
      return String(input.version);
    case "reaction":
      // polaroid id + UTC hour: the author's whisper is batched hourly.
      return utcHour(input.at);
    case "summon_new":
      // summon id + rise number (0 = creation or cancellation).
      return String(input.rise);
    case "candle_flickering":
      // bond id + entry count: one per Lit → Flickering entry (P-CANDLE-h).
      return String(input.entry);
    case "curse_reminder":
      // node id + day (D1 / D3 / D6).
      return String(input.day);
    case "bond_request":
    case "bond_formed":
    case "game_finished":
    case "polaroid_tagged":
    case "summon_confirmed":
    case "ghost_lit":
      return "";
  }
}

/**
 * FR-WHISPER-002: whispers are deduplicated by `(recipient, kind, subject_id, dedupe_bucket)`.
 * The parts are joined with `|`, which none of them can contain (uuids, enum names and
 * numbers), so distinct tuples always produce distinct keys (P-BOND-g).
 */
export function dedupeKey(
  recipient: string,
  kind: WhisperKind,
  subjectId: string,
  bucket = "",
): string {
  return `${recipient}|${kind}|${subjectId}|${bucket}`;
}

export interface WhisperDedupe {
  key: string;
  recipient: string;
  kind: WhisperKind;
  subjectId: string;
  bucket: string;
}

/** Builds the full dedupe tuple and key for one whisper. */
export function whisperDedupe(recipient: string, input: DedupeInput): WhisperDedupe {
  const subjectId = subjectIdOf(input);
  const bucket = dedupeBucketOf(input);
  return {
    key: dedupeKey(recipient, input.kind, subjectId, bucket),
    recipient,
    kind: input.kind,
    subjectId,
    bucket,
  };
}

/** The deep-link inputs of the §8.7 "Deep link" column. */
export type DeepLinkInput =
  | { kind: "bond_request" }
  | { kind: "bond_formed"; handle: string }
  | { kind: "your_turn"; roomId: string; token?: string }
  | { kind: "game_finished"; roomId: string }
  | { kind: "polaroid_tagged"; polaroidId: string }
  | { kind: "reaction"; polaroidId: string }
  | { kind: "summon_new"; summonId: string }
  | { kind: "summon_confirmed"; summonId: string }
  | { kind: "candle_flickering"; handle: string }
  | { kind: "curse_reminder" }
  | { kind: "ghost_lit"; handle?: string };

/** FR-WHISPER-005: every whisper deep-links to its subject (§8.7 table). */
export function deepLink(whisper: DeepLinkInput): string {
  switch (whisper.kind) {
    case "bond_request":
      return "/haunt#requests";
    case "bond_formed":
    case "candle_flickering":
      return `/u/${whisper.handle}`;
    case "your_turn":
      // A quick game carries no token; a catch-up game's key travels in the link.
      return whisper.token === undefined
        ? `/arcade#room-${whisper.roomId}`
        : `/g/${whisper.token}`;
    case "game_finished":
      // The room summary lives on the room's Arcade card.
      return `/arcade#room-${whisper.roomId}`;
    case "polaroid_tagged":
    case "reaction":
      return `/wall#${whisper.polaroidId}`;
    case "summon_new":
    case "summon_confirmed":
      return `/summons#${whisper.summonId}`;
    case "curse_reminder":
      return "/curse";
    case "ghost_lit":
      // `/u/[handle]` once the ghost is a bond, otherwise back to the tape.
      return whisper.handle === undefined ? "/curse" : `/u/${whisper.handle}`;
  }
}

/** FR-WHISPER-003: the unread count on the Haunt tab, capped at "9+". */
export function unreadBadge(unread: number): string {
  if (!Number.isFinite(unread) || unread <= 0) return "";
  if (unread > 9) return "9+";
  return String(Math.floor(unread));
}
