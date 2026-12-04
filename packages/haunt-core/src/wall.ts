// Memory Wall rules: who may see a Polaroid, what may be tagged, captions, reaction
// visibility and the feed cursor (§8.8, FR-WALL-004…011, P-BOND-e, P-BOND-h).
import { CAPTION_MAX, POLAROID_MAX_TAGS, URL_RE } from "@sd/contracts";
import type { ErrorCode } from "@sd/contracts";
import { checkTextAllowed } from "./profanity";

export interface PolaroidVisibilityInput {
  viewer: string;
  author: string;
  /** An active bond exists between viewer and author at read time. */
  activeBond: boolean;
  /** Either player blocks the other (§8.10). */
  blockedEitherWay: boolean;
  /** `polaroids.hidden_at`: 3 distinct reports or an admin hide (FR-WALL-011). */
  hiddenAt: Date | null;
  /** `polaroids.deleted_at` (FR-WALL-010). */
  deletedAt: Date | null;
  /** This viewer reported it, so it is hidden for them immediately (FR-WALL-011). */
  hiddenForViewer: boolean;
}

/**
 * FR-WALL-005 / P-BOND-e: a Polaroid is readable by its author, or by an active bond of the
 * author with no block either way — evaluated at read time, so ending a bond or blocking
 * hides it instantly.
 *
 * A globally hidden Polaroid (3 reports) is hidden from everyone including its author while
 * the team reviews it — the conservative reading of "hide it for everyone pending team review"
 * (§0.2 rule 1).
 */
export function canSeePolaroid(input: PolaroidVisibilityInput): boolean {
  if (input.deletedAt !== null) return false;
  if (input.hiddenAt !== null) return false;
  if (input.hiddenForViewer) return false;
  if (input.blockedEitherWay) return false;
  if (input.viewer === input.author) return true;
  return input.activeBond;
}

export type TagCheck = { ok: true; tags: string[] } | { ok: false; code: ErrorCode };

/**
 * FR-WALL-004 / P-BOND-h: at most 5 tags, each an active bond of the author. Duplicates are
 * collapsed before counting. `authorActiveBondIds` is the author's active-bond player ids.
 */
export function validateTags(
  authorActiveBondIds: readonly string[],
  tags: readonly string[],
): TagCheck {
  const unique = [...new Set(tags)];
  if (unique.length > POLAROID_MAX_TAGS) return { ok: false, code: "invalid_request" };
  const bonds = new Set(authorActiveBondIds);
  for (const tag of unique) {
    if (!bonds.has(tag)) return { ok: false, code: "not_bonded" };
  }
  return { ok: true, tags: unique };
}

export interface ReactionVisibility {
  /** Every viewer sees their own reaction state. */
  own: boolean;
  /** Only the author sees who reacted (FR-WALL-008). */
  whoReacted: boolean;
  /** Nobody ever sees totals. */
  totals: false;
}

export function reactionVisibility(viewerIsAuthor: boolean): ReactionVisibility {
  return { own: true, whoReacted: viewerIsAuthor, totals: false };
}

export type CaptionCheck = { ok: true; caption: string } | { ok: false; code: ErrorCode };

/**
 * Captions: ≤ 280 characters, no links (`caption_has_url`), and they pass the text filter
 * (FR-WALL-004, FR-PROF-009). The caption is trimmed; an empty caption is allowed.
 */
export function validateCaption(caption: string): CaptionCheck {
  const trimmed = caption.trim();
  if (trimmed.length > CAPTION_MAX) return { ok: false, code: "invalid_request" };
  if (URL_RE.test(trimmed)) return { ok: false, code: "caption_has_url" };
  if (!checkTextAllowed(trimmed)) return { ok: false, code: "invalid_request" };
  return { ok: true, caption: trimmed };
}

export interface WallCursor {
  createdAt: Date;
  id: string;
}

const B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** base64url over ASCII. Hand-rolled: this package may not import `node:*` (§11.2). */
function toBase64Url(ascii: string): string {
  let out = "";
  for (let i = 0; i < ascii.length; i += 3) {
    const a = ascii.charCodeAt(i);
    const b = i + 1 < ascii.length ? ascii.charCodeAt(i + 1) : NaN;
    const c = i + 2 < ascii.length ? ascii.charCodeAt(i + 2) : NaN;
    out += B64_ALPHABET[a >> 2] ?? "";
    out += B64_ALPHABET[((a & 3) << 4) | (Number.isNaN(b) ? 0 : b >> 4)] ?? "";
    if (!Number.isNaN(b)) {
      out += B64_ALPHABET[((b & 15) << 2) | (Number.isNaN(c) ? 0 : c >> 6)] ?? "";
    }
    if (!Number.isNaN(c)) out += B64_ALPHABET[c & 63] ?? "";
  }
  return out;
}

function fromBase64Url(encoded: string): string | null {
  let bits = 0;
  let acc = 0;
  let out = "";
  for (const ch of encoded) {
    const value = B64_ALPHABET.indexOf(ch);
    if (value < 0) return null;
    acc = (acc << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCharCode((acc >> bits) & 0xff);
    }
  }
  return out;
}

/**
 * Feed cursor (FR-WALL-007): `created_at|id`, base64url. Reverse-chronological keyset paging,
 * no ranking and no counts, so the cursor carries only the sort key.
 */
export function encodeWallCursor(cursor: WallCursor): string {
  return toBase64Url(`${cursor.createdAt.toISOString()}|${cursor.id}`);
}

export function decodeWallCursor(encoded: string): WallCursor | null {
  const raw = fromBase64Url(encoded);
  if (raw === null) return null;
  const separator = raw.indexOf("|");
  if (separator <= 0) return null;
  const iso = raw.slice(0, separator);
  const id = raw.slice(separator + 1);
  if (id.length === 0) return null;
  const createdAt = new Date(iso);
  if (Number.isNaN(createdAt.getTime()) || createdAt.toISOString() !== iso) return null;
  return { createdAt, id };
}

export const wallPageCursor = { encode: encodeWallCursor, decode: decodeWallCursor } as const;

/** The module §10.4 names `wallRules`. */
export const wallRules = {
  canSeePolaroid,
  validateTags,
  reactionVisibility,
  validateCaption,
  wallPageCursor,
} as const;
