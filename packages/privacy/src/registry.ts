// The local-name registry read by the network chokepoint (§15.4 layer 3, FR-PRIV-002). `lib/ghosts` registers
// every local secret when it loads or saves one; `lib/api.ts` scans each outgoing request against it.
//
// What a registration becomes:
//   name, label → word tokens of ≥ 3 letters (any script; NFC; matched case-insensitively, word-bounded);
//   phone       → its digits (≥ 7); requests are matched on the last 7 digits, so "+91 99999 12345",
//                 "09999912345" and "9999912345" all hit;
//   memory      → the phone-like runs, emails and URLs inside it (the parts redaction strips). Names inside a
//                 memory are covered by the ghost-name registration;
//   key         → an exact string of ≥ 8 characters (room keys and other opaque local secrets).
// The registry lives in memory only. It is never logged or sent.
import { EMAIL_RE, URL_RE } from "@sd/contracts";

export type SecretKind = "name" | "phone" | "label" | "memory" | "key";

export interface SecretTokens {
  /** Lower-cased NFC word tokens (≥ 3 letters) from names and labels. */
  readonly words: readonly string[];
  /** Digit strings (≥ 7 digits) from phones and phone-like runs in memories. */
  readonly digits: readonly string[];
  /** Exact strings (emails, URLs, keys), compared case-insensitively. */
  readonly exact: readonly string[];
}

export const MIN_NAME_TOKEN_LETTERS = 3;
export const MIN_PHONE_DIGITS = 7;
export const MIN_KEY_LENGTH = 8;

/** Separators allowed inside a phone-like run (§14.2: spaces, dashes, dots; plus brackets and "+"). */
export const PHONE_SEPARATORS = "\\s\\-.()+";
const PHONE_RUN_RE = new RegExp(`\\p{Nd}(?:[${PHONE_SEPARATORS}]*\\p{Nd})*`, "gu");

const words = new Set<string>();
const digitSecrets = new Set<string>();
const exact = new Set<string>();

/** Maps decimal digits of any script to ASCII where they're Devanagari; leaves others as they are. */
export function asciiDigits(s: string): string {
  return s.replace(/[०-९]/g, (d) => String((d.codePointAt(0) ?? 0x966) - 0x966));
}

/**
 * Splits a name into word tokens: NFC, split on anything that isn't a letter or combining mark (whitespace,
 * punctuation, digits, emoji), keep tokens with ≥ 3 letters. Tokens keep their original case; compare with
 * `foldToken`.
 */
export function nameTokens(name: string): string[] {
  const parts = name.normalize("NFC").split(/[^\p{L}\p{M}]+/u);
  const out: string[] = [];
  for (const p of parts) {
    const letters = p.match(/\p{L}/gu)?.length ?? 0;
    if (letters >= MIN_NAME_TOKEN_LETTERS && !out.includes(p)) out.push(p);
  }
  return out;
}

/** Case-folds a token for comparison (lower case, NFC). */
export function foldToken(token: string): string {
  return token.normalize("NFC").toLowerCase();
}

/** Phone-like runs in `text` (digits with separators), as digit-only strings with ≥ `min` digits. */
export function phoneLikeRuns(text: string, min = MIN_PHONE_DIGITS): string[] {
  const out: string[] = [];
  for (const m of asciiDigits(text).match(PHONE_RUN_RE) ?? []) {
    const digits = m.replace(/\D/g, "");
    if (digits.length >= min) out.push(digits);
  }
  return out;
}

function globalOf(re: RegExp): RegExp {
  return new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);
}
export const EMAIL_RE_G = globalOf(EMAIL_RE);
export const URL_RE_G = globalOf(URL_RE);

/** Registers one local secret. Empty or too-short values register nothing. */
export function registerSecret(kind: SecretKind, value: string): void {
  if (typeof value !== "string" || value.trim() === "") return;
  switch (kind) {
    case "name":
    case "label":
      for (const tok of nameTokens(value)) words.add(foldToken(tok));
      return;
    case "phone": {
      const digits = asciiDigits(value).replace(/\D/g, "");
      if (digits.length >= MIN_PHONE_DIGITS) digitSecrets.add(digits);
      return;
    }
    case "memory":
      for (const run of phoneLikeRuns(value)) digitSecrets.add(run);
      for (const m of value.match(EMAIL_RE_G) ?? []) exact.add(m.toLowerCase());
      for (const m of value.match(URL_RE_G) ?? []) exact.add(m.toLowerCase());
      return;
    case "key":
      if (value.length >= MIN_KEY_LENGTH) exact.add(value.toLowerCase());
      return;
  }
}

/** Forgets every registered secret (sign-out, "clear this device", tests). */
export function clearSecrets(): void {
  words.clear();
  digitSecrets.clear();
  exact.clear();
}

/** A snapshot of the registry. For the scanner and tests only: never log or send it. */
export function secretTokens(): SecretTokens {
  return { words: [...words], digits: [...digitSecrets], exact: [...exact] };
}
