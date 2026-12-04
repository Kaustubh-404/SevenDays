// Profanity and slur matching for handles, display names, epitaphs and captions
// (§8.2 "Filter", FR-PROF-009, FR-WALL-004).
//
// Pure and list-driven. The lists live in `profanity-lists.ts`; pass your own through the
// `lists` parameter in tests.
//
// Policy (the "Scunthorpe" question), in the order the rules run:
//  1. Normalise: lowercase, fold leetspeak (`0→o 1→i 3→e 4→a 5→s 7→t @→a $→s`), collapse runs
//     of 3 or more identical characters to one, and build both the token list (split on
//     separators) and the separator-stripped string (so `a.s.s` and `f u c k` are caught).
//  2. An allowlisted token is always allowed.
//  3. Short, ambiguous terms (`TOKEN_TERMS`) match only a whole token, or a whole token plus
//     one suffix from `TOKEN_SUFFIXES`. So "assam", "classic", "shiitake", "shitake",
//     "Shital", "Chaudhary", "Wankhede", "Dickens" and "Scunthorpe" all pass, while "asses",
//     "shitty" and "a_s_s" are refused. The cost of this choice is that an embedded insult
//     like "bigshitname" is not caught unless one of its parts is a token or a strong term.
//  4. Long, unambiguous terms (`STRONG_TERMS`, `SLUR_TERMS`) match anywhere, including across
//     stripped separators.
//  5. Devanagari terms match anywhere in the Devanagari text.
//
// The matched term is returned for tests and logs only. It is never shown to a player: the
// route answers with `handle_invalid` / `invalid_request` and the copy in `packages/copy`.
import {
  ALLOWLIST,
  DEVANAGARI_TERMS,
  SLUR_TERMS,
  STRONG_TERMS,
  TOKEN_TERMS,
} from "./profanity-lists";

/** §8.2 leetspeak folding, plus `7→t` and `$→s`. */
export const LEET_MAP: Readonly<Record<string, string>> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  $: "s",
};

/** Suffixes a token term may carry and still match. */
export const TOKEN_SUFFIXES: readonly string[] = [
  "s",
  "es",
  "ed",
  "er",
  "ers",
  "ing",
  "y",
  "ies",
  "z",
  "zz",
  "head",
  "heads",
  "face",
  "faces",
  "hole",
  "holes",
  "bag",
  "bags",
];

export interface ProfanityLists {
  tokenTerms: readonly string[];
  strongTerms: readonly string[];
  devanagariTerms: readonly string[];
  allowlist: readonly string[];
}

export const DEFAULT_LISTS: ProfanityLists = {
  tokenTerms: TOKEN_TERMS,
  strongTerms: [...STRONG_TERMS, ...SLUR_TERMS],
  devanagariTerms: DEVANAGARI_TERMS,
  allowlist: ALLOWLIST,
};

const SEPARATORS = /[^\p{L}\p{M}\p{N}]+/u;
const NOT_WORD = /[^\p{L}\p{M}\p{N}]+/gu;
const LATIN_OR_DIGIT = /[a-z0-9]/;

/** Lowercase and fold leetspeak. */
export function leetNormalise(input: string): string {
  let out = "";
  for (const ch of input.toLowerCase()) {
    out += LEET_MAP[ch] ?? ch;
  }
  return out;
}

/** Collapses runs of 3 or more identical characters to one (`shiiiit` → `shit`). */
export function collapseRuns(input: string): string {
  return input.replace(/(.)\1{2,}/gu, "$1");
}

export interface NormalisedForms {
  /** Leet-folded tokens, split on anything that isn't a letter, mark or number. */
  tokens: string[];
  /** The same text with every separator removed. */
  squashed: string;
  /** Separator-stripped, case-folded original — for Devanagari, which has no leetspeak. */
  script: string;
}

export interface NormalisedText extends NormalisedForms {
  /**
   * The same three forms with runs of 3 or more identical characters collapsed to one.
   * Both sets are matched: collapsing alone would turn `assss` into `as` and lose the match,
   * and not collapsing would let `biiitch` through.
   */
  collapsed: NormalisedForms;
}

function formsOf(folded: string, script: string): NormalisedForms {
  return {
    tokens: folded.split(SEPARATORS).filter((t) => t.length > 0),
    squashed: folded.replace(NOT_WORD, ""),
    script: script.replace(NOT_WORD, ""),
  };
}

export function normaliseForMatch(input: string): NormalisedText {
  const folded = leetNormalise(input);
  const script = input.toLowerCase();
  return {
    ...formsOf(folded, script),
    collapsed: formsOf(collapseRuns(folded), collapseRuns(script)),
  };
}

function matchesTokenTerm(token: string, terms: ReadonlySet<string>): string | null {
  if (terms.has(token)) return token;
  for (const suffix of TOKEN_SUFFIXES) {
    if (token.length > suffix.length && token.endsWith(suffix)) {
      const stem = token.slice(0, token.length - suffix.length);
      if (stem.length >= 3 && terms.has(stem)) return stem;
    }
  }
  return null;
}

function matchesStrongTerm(haystack: string, terms: readonly string[]): string | null {
  for (const term of terms) {
    if (term.length > 0 && haystack.includes(term)) return term;
  }
  return null;
}

/**
 * Returns the term that matched, or null when the text is clean.
 * Never show the return value to a player.
 */
/** The distinct variants of one string: itself, and its run-collapsed form. */
const variantsOf = (plain: string, collapsed: string): string[] =>
  plain === collapsed ? [plain] : [plain, collapsed];

export function profanityMatch(input: string, lists: ProfanityLists = DEFAULT_LISTS): string | null {
  const n = normaliseForMatch(input);
  const allowed = new Set(lists.allowlist);
  const tokenTerms = new Set(lists.tokenTerms);

  for (const script of variantsOf(n.script, n.collapsed.script)) {
    const deva = matchesStrongTerm(script, lists.devanagariTerms);
    if (deva !== null) return deva;
  }

  for (let i = 0; i < n.tokens.length; i += 1) {
    const forms = variantsOf(n.tokens[i] ?? "", n.collapsed.tokens[i] ?? "");
    if (forms.some((form) => allowed.has(form))) continue;
    for (const form of forms) {
      const tokenHit = matchesTokenTerm(form, tokenTerms);
      if (tokenHit !== null) return tokenHit;
      const strongHit = matchesStrongTerm(form, lists.strongTerms);
      if (strongHit !== null) return strongHit;
    }
  }

  // The separator-stripped string catches `a.s.s`, `f u c k` and `a s s h o l e`. Short terms
  // must still equal the whole stripped string (never a substring of it), so a multi-word name
  // like "Class Icon" or "Pass Assam" stays clean; long terms may match inside it.
  const squashedForms = variantsOf(n.squashed, n.collapsed.squashed);
  if (!squashedForms.some((form) => allowed.has(form))) {
    for (const form of squashedForms) {
      if (!LATIN_OR_DIGIT.test(form)) continue;
      const squashedToken = matchesTokenTerm(form, tokenTerms);
      if (squashedToken !== null) return squashedToken;
      const strongHit = matchesStrongTerm(form, lists.strongTerms);
      if (strongHit !== null) return strongHit;
    }
  }

  return null;
}

export function containsProfanity(input: string, lists: ProfanityLists = DEFAULT_LISTS): boolean {
  return profanityMatch(input, lists) !== null;
}

/**
 * The gate for free text a player chooses: display names, epitaphs and Polaroid captions
 * (FR-PROF-009, FR-WALL-004). True means allowed.
 */
export function checkTextAllowed(text: string, lists: ProfanityLists = DEFAULT_LISTS): boolean {
  return !containsProfanity(text, lists);
}
