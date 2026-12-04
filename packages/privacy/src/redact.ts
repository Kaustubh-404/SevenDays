// Client-side redaction and restore for AI drafting (§14.3, FR-AI-002, FR-AI-008, FR-PRIV-008, P-PRIV-b).
//   1. Inputs (local only): the ghost's name, phone (optional) and memory.
//   2. Tokenise the name: split on whitespace/punctuation; keep tokens of ≥ 3 letters (any script).
//   3. Replace each token in the memory (case-insensitive, word-bounded, Unicode-aware) with `{friend}`;
//      collapse adjacent placeholders into one.
//   4. Strip phone-like runs (7+ digits after removing separators), emails and URLs.
//   5. Trim to 160 characters at a word boundary.
//   6. `buildDraftPayload` produces the exact DraftRequest shown under "What leaves your phone".
//   7. After the response, `restoreOpener` puts the first name back on the device.
// Steps 3–5 repeat until nothing changes, so trimming can never re-expose a token, a URL or a number.
import { DraftRequest } from "@sd/contracts";
import type { DraftTone, GAPS, HOW_WE_KNEW, Lang } from "@sd/contracts";
import { EMAIL_RE_G, URL_RE_G, asciiDigits, nameTokens } from "./registry";

export const FRIEND = "{friend}";
export const MEMORY_MAX = 160;
/** Runs of this many digits that also appear in the ghost's phone are stripped even if shorter than 7. */
export const PHONE_FRAGMENT_DIGITS = 5;

export interface RedactInput {
  readonly name: string;
  readonly phone?: string | undefined;
  readonly memory: string;
  /**
   * Other local names to replace with `{friend}` too (e.g. pass-recipient labels): FR-AI-002 "the ghost's name
   * and any typed name-like token". The chokepoint would otherwise block a memory that mentions them.
   */
  readonly alsoRedact?: readonly string[] | undefined;
}

// A name token ends where its letters end: digits glued to a name ("Riya2") must not shield it (UIP-08,
// docs/pbt/2026-12-04-UIP-08.md). The chokepoint scanner keeps its digit-inclusive boundary on purpose: it scans whole
// bodies with UUIDs and ids, where a letters-only boundary would block requests whose ids contain the name's letters.
const WORD = "[\\p{L}\\p{M}]";
const PHONE_RUN_RE = /[+(]?\p{Nd}(?:[\s\-.()+]*\p{Nd})*\)?/gu;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tokenPattern(names: readonly string[]): RegExp | null {
  const variants = new Set<string>();
  for (const n of names) {
    for (const tok of nameTokens(n)) {
      variants.add(tok);
      variants.add(tok.toLowerCase());
      variants.add(tok.toUpperCase());
    }
  }
  if (variants.size === 0) return null;
  const alts = [...variants].sort((a, b) => b.length - a.length).map(escapeRe);
  return new RegExp(`(?<!${WORD})(?:${alts.join("|")})(?!${WORD})`, "giu");
}

function stripContacts(s: string, phoneDigits: string): string {
  let out = s.replace(EMAIL_RE_G, " ").replace(URL_RE_G, " ");
  out = out.replace(PHONE_RUN_RE, (run) => {
    const digits = asciiDigits(run).replace(/\D/g, "");
    if (digits.length >= 7) return " ";
    if (
      phoneDigits.length > 0 &&
      digits.length >= PHONE_FRAGMENT_DIGITS &&
      phoneDigits.includes(digits)
    )
      return " ";
    return run;
  });
  return out;
}

/** Replaces name tokens everywhere except inside existing `{friend}` placeholders (a ghost may be "Friend"). */
function replaceNames(s: string, pattern: RegExp): string {
  return s
    .split(FRIEND)
    .map((part) => part.replace(pattern, FRIEND))
    .join(FRIEND);
}

function collapsePlaceholders(s: string): string {
  return s.replace(/\{friend\}(?:[\s\-‐–—'’.]*\{friend\})+/g, FRIEND);
}

function tidy(s: string): string {
  return s
    .replace(/\s+/g, " ")
    .replace(/\s+([,.!?;:।])/g, "$1")
    .trim();
}

/** Trims to ≤ max UTF-16 units, at the last whitespace if there is one; never splits `{friend}` or a pair. */
function trimToMax(s: string, max: number): string {
  if (s.length <= max) return s;
  const head = s.slice(0, max + 1);
  const ws = head.search(/\s(?=\S*$)/u);
  if (ws > 0) return s.slice(0, ws).trimEnd();
  let cut = max;
  const code = s.charCodeAt(cut - 1);
  if (code >= 0xd800 && code <= 0xdbff) cut--;
  const lastOpen = s.lastIndexOf(FRIEND, cut - 1);
  if (lastOpen >= 0 && lastOpen + FRIEND.length > cut) cut = lastOpen;
  return s.slice(0, cut).trimEnd();
}

/**
 * Redacts a memory hint on the device (§14.3). The result contains no name token of ≥ 3 letters from `name`
 * (or `alsoRedact`), no run of 7+ digits, no email and no URL, and is at most 160 characters.
 */
export function redactMemory(input: RedactInput): string {
  const pattern = tokenPattern([input.name, ...(input.alsoRedact ?? [])]);
  const phoneDigits = asciiDigits(input.phone ?? "").replace(/\D/g, "");
  let s = input.memory.normalize("NFC");
  for (let i = 0; i < 16; i++) {
    let next = stripContacts(s, phoneDigits);
    if (pattern) next = replaceNames(next, pattern);
    next = trimToMax(tidy(collapsePlaceholders(next)), MEMORY_MAX);
    if (next === s) break;
    s = next;
  }
  return s;
}

/** The ghost's first name: the first whitespace-separated part of the name, trimmed. */
export function firstNameOf(name: string): string {
  return name.normalize("NFC").trim().split(/\s+/u)[0] ?? "";
}

/**
 * Re-inserts the name on the device (§14.3 step 7, FR-AI-008). Every `{friend}` becomes `name` (the validator
 * allows at most one); an opener without the placeholder is returned unchanged.
 */
export function restoreOpener(text: string, firstName: string): string {
  return text.split(FRIEND).join(firstName);
}

export interface DraftPayloadInput {
  readonly nodeId: string;
  readonly lang: Lang;
  readonly vibe: DraftTone;
  readonly howWeKnew: (typeof HOW_WE_KNEW)[number];
  readonly gap: (typeof GAPS)[number];
  /** Local only. Used for redaction, never copied into the payload. */
  readonly ghost: { readonly name: string; readonly phone?: string | undefined };
  /** Local only. Redacted before it goes anywhere. */
  readonly memory?: string | undefined;
  readonly alsoRedact?: readonly string[] | undefined;
  readonly includeCandleLink?: boolean | undefined;
}

/**
 * The exact `POST /api/draft` body (§14.2), in spec key order, validated by the contracts schema. Show it with
 * `draftPayloadPreview` under "What leaves your phone" before sending (FR-PRIV-008).
 */
export function buildDraftPayload(input: DraftPayloadInput): DraftRequest {
  const memory =
    input.memory === undefined
      ? ""
      : redactMemory({
          name: input.ghost.name,
          phone: input.ghost.phone,
          memory: input.memory,
          alsoRedact: input.alsoRedact,
        });
  return DraftRequest.parse({
    nodeId: input.nodeId,
    lang: input.lang,
    vibe: input.vibe,
    howWeKnew: input.howWeKnew,
    gap: input.gap,
    ...(memory !== "" ? { memory } : {}),
    includeCandleLink: input.includeCandleLink === true,
  });
}

/** The exact JSON shown in the "What leaves your phone" preview (byte-for-byte what is sent, pretty-printed). */
export function draftPayloadPreview(req: DraftRequest): string {
  return JSON.stringify(req, null, 2);
}
