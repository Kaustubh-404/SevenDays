// Word lists for the profanity and slur filter (§8.2 "Filter", FR-PROF-009).
//
// The lists are stored obfuscated so that the repository, code review and search results don't
// read as a wall of slurs: Latin-script entries are ROT13, Devanagari entries are `\u` escapes.
// They are decoded once at module load. Obfuscation is for the humans reading the repo, not a
// security measure.
//
// How entries are matched (see `profanity.ts` for the normaliser and the rules):
//   TOKEN_TERMS      — matched as a whole token, or a whole token plus one suffix from
//                      `TOKEN_SUFFIXES`. Short terms live here: matching them as substrings is
//                      what produces "Scunthorpe" problems ("classic", "assam", "shiitake",
//                      "Shital", "Chaudhary", "Wankhede" are all real tokens that contain a
//                      short vulgar stem).
//   STRONG_TERMS     — matched anywhere inside a token or inside the separator-stripped string.
//                      Only long, unambiguous strings belong here.
//   DEVANAGARI_TERMS — matched anywhere in the Devanagari text (no case, no leetspeak).
//   ALLOWLIST        — tokens that are always allowed, checked before any rule. Short, because
//                      the rules above are already conservative by construction.
//
// Slurs: `SLUR_TERMS` is deliberately empty in source. Caste, religious, regional and ethnic
// slurs (English, Hindi, Hinglish) are added by the safety owner from the moderation list and
// reviewed by a native speaker before release (§17.12 review rule, §18.5 launch checklist).
// The matcher treats them exactly like `STRONG_TERMS`; `profanity.test.ts` covers that path
// with injected fictional terms, so the behaviour is tested without shipping a slur wordlist
// in the repository.

const rot13 = (s: string): string =>
  s.replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 97 + 13) % 26) + 97));

const decode = (xs: readonly string[]): readonly string[] => xs.map(rot13);

/** English, whole-token. */
const TOKEN_EN = [
  "nff",
  "nefr",
  "fuvg",
  "cvff",
  "penc",
  "qvpx",
  "pbpx",
  "cevpx",
  "phag",
  "gjng",
  "jnax",
  "fyhg",
  "juber",
  "ovgpu",
  "onfgneq",
  "shpx",
  "spx",
  "shx",
  "obyybpxf",
  "ohttre",
];

/** Romanised Hindi / Hinglish, whole-token. */
const TOKEN_HI = [
  "tnaqh",
  "tnnaqh",
  "puhgvln",
  "puhgvlr",
  "puhgvn",
  "enaqv",
  "unenzv",
  "xnzvan",
  "xnzvar",
  "ynhqn",
  "yhaq",
  "oubfqn",
  "oubfqv",
  "znqnepubq",
  "ourapubq",
  "orurapubq",
  "ourapubqu",
  "znqnepubqu",
  "pubq",
  "pubqh",
  "tnnaq",
  "gnggv",
];

/** English, substring. */
const STRONG_EN = [
  "zbgureshpx",
  "nffubyr",
  "nefrubyr",
  "ohyyfuvg",
  "qvpxurnq",
  "shpxsnpr",
  "fuvgurnq",
  "shpxvat",
  "shpxre",
  "pbpxfhpx",
];

/** Romanised Hindi / Hinglish, substring. */
const STRONG_HI = [
  "znqnepubq",
  "ourapubq",
  "orurapubq",
  "oubfqvxr",
  "oubfqvjnyn",
  "tnaqznen",
  "puhgznevxr",
];

/** Common tokens that would otherwise trip a rule. */
const ALLOW = [
  "fphagubecr",
  "pynffvp",
  "pynffvpf",
  "pynff",
  "nffnz",
  "nffnffva",
  "nffrff",
  "nffrffzrag",
  "fuvvgnxr",
  "fuvgnxr",
  "fuvgny",
  "fuvgvw",
  "pbpxgnvy",
  "pbpxcvg",
  "crnpbpx",
  "qvpxraf",
  "qvpxfba",
  "nanylfvf",
  "nanylfg",
  "jnaxurqr",
  "punhqunel",
  "pubqunel",
  "pubjquhel",
  "enaqrrc",
  "tnaquv",
  "gvgna",
  "phzva",
  "ohggre",
  "znff",
  "onff",
  "cnff",
  "cnffntr",
  "pbzcnff",
  "rzonffl",
  "tynff",
  "tenff",
];

export const TOKEN_TERMS: readonly string[] = decode([...TOKEN_EN, ...TOKEN_HI]);
export const STRONG_TERMS: readonly string[] = decode([...STRONG_EN, ...STRONG_HI]);
export const ALLOWLIST: readonly string[] = decode(ALLOW);

/** Hindi (Devanagari), substring. */
export const DEVANAGARI_TERMS: readonly string[] = [
  "गांडू",
  "चूतिया",
  "रंडी",
  "हरामी",
  "कमीना",
  "भोसड़ी",
  "मादरचोद",
  "भेनचोद",
  "लंड",
  "गांड",
];

/**
 * Slurs, matched as substrings. Empty in source on purpose — see the note at the top of this
 * file. Populate from the reviewed moderation list at deploy time, not here.
 */
export const SLUR_TERMS: readonly string[] = [];
