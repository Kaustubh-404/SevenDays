// The runtime taint check of the network chokepoint (§15.4 layer 3, FR-PRIV-002, P-PRIV-a/b).
// `lib/api.ts` serialises every request (URL, headers, body) and calls `scanPayload`; a hit blocks the request
// and shows CP-ERR-privacy_block. The result never contains the matched values, so nothing can log them.
//
// Matching, against every registered secret (registry.ts):
//   - name/label tokens: case-insensitive, Unicode-aware, word-bounded (letters, marks and digits of any script
//     are word characters), so "Riya" hits "riya", "RIYA", "Riya's", "riya_s" but not "Riyaz" or "priya";
//   - numbers: the last 7 digits of each stored number inside any phone-like run (digits separated only by
//     spaces, dashes, dots, brackets or "+"), so formatting can't hide a number;
//   - exact secrets (emails, URLs, keys): case-insensitive substring.
// The payload is checked as sent and also JSON-unescaped and URL-decoded, so "\nRiya", "Riya" and
// "%20Riya" are caught. The `{friend}` placeholder is ignored (it is ours, not a name).
import { foldToken, phoneLikeRuns, secretTokens } from "./registry";

export interface ScanResult {
  readonly blocked: boolean;
  /** How many distinct registered secrets were found (never which ones). */
  readonly hits: number;
}

const WORD = "[\\p{L}\\p{M}\\p{N}]";
const wordRegexCache = new Map<string, RegExp>();

function wordRegex(token: string): RegExp {
  let re = wordRegexCache.get(token);
  if (!re) {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    re = new RegExp(`(?<!${WORD})${escaped}(?!${WORD})`, "u");
    wordRegexCache.set(token, re);
  }
  return re;
}

function jsonUnescape(s: string): string {
  return s
    .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\[nrtbf]/g, " ")
    .replace(/\\(["\\/])/g, "$1");
}

function urlDecode(s: string): string {
  return s.replace(/\+/g, " ").replace(/(?:%[0-9A-Fa-f]{2})+/g, (seq) => {
    try {
      return decodeURIComponent(seq);
    } catch {
      return seq;
    }
  });
}

const MAX_DECODE_ROUNDS = 3;

/**
 * The forms of a payload that are scanned: as sent, then repeatedly JSON-unescaped and URL-decoded (so double
 * encoding doesn't hide anything). Case-folded, with the `{friend}` placeholder blanked out.
 */
export function payloadVariants(serialised: string): string[] {
  const seen = new Set<string>([serialised]);
  let frontier = [serialised];
  for (let round = 0; round < MAX_DECODE_ROUNDS && frontier.length > 0; round++) {
    const next: string[] = [];
    for (const v of frontier) {
      for (const d of [jsonUnescape(v), urlDecode(v), urlDecode(jsonUnescape(v))]) {
        if (!seen.has(d)) {
          seen.add(d);
          next.push(d);
        }
      }
    }
    frontier = next;
  }
  return [...new Set([...seen].map((v) => foldToken(v).replace(/\{friend\}/g, " ")))];
}

/**
 * Scans one serialised outgoing payload against the local-name registry. Pure with respect to its input and
 * the current registry; returns only a count.
 */
export function scanPayload(serialised: string): ScanResult {
  const { words, digits, exact } = secretTokens();
  if (words.length === 0 && digits.length === 0 && exact.length === 0)
    return { blocked: false, hits: 0 };
  const variants = payloadVariants(serialised);
  let hits = 0;
  for (const w of words) if (variants.some((v) => wordRegex(w).test(v))) hits++;
  if (digits.length > 0) {
    const runs = variants.flatMap((v) => phoneLikeRuns(v));
    for (const d of digits) {
      const tail = d.slice(-7);
      if (runs.some((r) => r.includes(tail))) hits++;
    }
  }
  for (const e of exact) if (variants.some((v) => v.includes(e))) hits++;
  return { blocked: hits > 0, hits };
}
