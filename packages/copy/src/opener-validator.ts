// Deterministic opener validator and assembler (§14.6, FR-AI-004/005/006/009/010, docs/spec-decisions.md #2).
//
// An opener is dropped if any of these holds:
//   - length < 40 or > 280 characters (> 230 when a candle link will follow);
//   - `{friend}` appears more than once, or any other `{placeholder}` appears (it would be sent literally);
//   - it contains a banned phrase (banned.ts BANNED_OPENER: curse talk, guilt, threats, death, religion);
//   - it contains digits that weren't in the memory hint (stops invented facts and phone numbers);
//   - it contains a URL, an email or an @handle (or a phone-like run);
//   - it is in the wrong script (Devanagari ratio < 0.6 for `hi`; any Devanagari for `en`/`hinglish`), or the
//     model labelled it with a different language than requested;
//   - it is a near-duplicate of an opener kept before it (normalised Levenshtein similarity > 0.8).
// Dropped slots are filled from the template deck (same language, matching tone where possible), so the
// result is always exactly 3 valid openers, each with an honest `source`.
import {
  DRAFT_TONES,
  EMAIL_RE,
  OPENER_MAX,
  OPENER_MAX_WITH_LINK,
  OPENER_MIN,
  OpenersSchema,
  URL_RE,
  hasLongDigitRun,
} from "@sd/contracts";
import type { DraftRequest, DraftTone, Lang, Opener } from "@sd/contracts";
import { BANNED_OPENER, findBanned } from "./banned";
import { templatesFor } from "./templates";

export const FRIEND_PLACEHOLDER = "{friend}";
export const NEAR_DUPLICATE_THRESHOLD = 0.8;
export const HI_MIN_DEVANAGARI_RATIO = 0.6;

export type OpenerDropReason =
  | "too_short"
  | "too_long"
  | "friend_repeated"
  | "stray_placeholder"
  | "banned_phrase"
  | "new_digits"
  | "contact_or_link"
  | "wrong_script"
  | "wrong_language"
  | "near_duplicate";

export type OpenerCheck = { ok: true } | { ok: false; reason: OpenerDropReason };

export interface OpenerContext {
  /** The requested language. */
  readonly lang: Lang;
  /** The redacted memory hint that was sent, if any (digits in it may be echoed). */
  readonly memory?: string | undefined;
  /** When true, the client will append a candle link, so openers must be ≤ 230 characters. */
  readonly includeCandleLink?: boolean | undefined;
  /** Openers already kept for this response, in order (for the near-duplicate rule). */
  readonly kept?: readonly string[] | undefined;
}

/** The three openers of a response, in slot order (ids o1, o2, o3). */
export type OpenerTriple = [Opener, Opener, Opener];

// ── Helpers ─────────────────────────────────────────────────────────────────────────────────────────────────

const DEVANAGARI = /[ऀ-ॿ꣠-ꣿ]/u;
const LETTER = /[\p{L}\p{M}]/u;

/** Share of letters (incl. combining marks) that are Devanagari, ignoring `{friend}`. 0 when there are none. */
export function devanagariRatio(text: string): number {
  let letters = 0;
  let deva = 0;
  for (const ch of text.split(FRIEND_PLACEHOLDER).join(" ")) {
    if (!LETTER.test(ch)) continue;
    letters++;
    if (DEVANAGARI.test(ch)) deva++;
  }
  return letters === 0 ? 0 : deva / letters;
}

export function hasDevanagari(text: string): boolean {
  return DEVANAGARI.test(text);
}

/**
 * Maximal runs of decimal digits in any script. Devanagari digits (०–९) are mapped to ASCII so "२०१२" equals
 * "2012"; other scripts' digits are kept as they are (a mismatch only makes the check stricter).
 */
export function digitRuns(text: string): string[] {
  const runs = text.match(/\p{Nd}+/gu) ?? [];
  return runs.map((r) => r.replace(/[०-९]/g, (d) => String((d.codePointAt(0) ?? 0x966) - 0x966)));
}

const HANDLE_RE = /(?:^|[^\p{L}\p{N}_.@])@[\p{L}\p{N}_]/u;

function hasContactOrLink(text: string): boolean {
  return URL_RE.test(text) || EMAIL_RE.test(text) || HANDLE_RE.test(text) || hasLongDigitRun(text);
}

function normaliseForSimilarity(text: string): string[] {
  const cleaned = text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(cleaned);
}

/** Levenshtein distance over code points. */
export function levenshtein(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    const ai = a[i - 1];
    for (let j = 1; j <= b.length; j++) {
      const cost = ai === b[j - 1] ? 0 : 1;
      curr[j] = Math.min((prev[j] ?? 0) + 1, (curr[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length] ?? 0;
}

/** 1 − distance / max length, on text lower-cased with punctuation and emoji removed. Identical → 1. */
export function similarity(a: string, b: string): number {
  const x = normaliseForSimilarity(a);
  const y = normaliseForSimilarity(b);
  const max = Math.max(x.length, y.length);
  if (max === 0) return 1;
  return 1 - levenshtein(x, y) / max;
}

function countOccurrences(text: string, needle: string): number {
  return text.split(needle).length - 1;
}

// ── The validator ───────────────────────────────────────────────────────────────────────────────────────────

/** Checks one opener text. Pure and deterministic. */
export function validateOpener(text: string, ctx: OpenerContext): OpenerCheck {
  const max = ctx.includeCandleLink === true ? OPENER_MAX_WITH_LINK : OPENER_MAX;
  if (text.trim().length < OPENER_MIN) return { ok: false, reason: "too_short" };
  if (text.length > max) return { ok: false, reason: "too_long" };
  if (countOccurrences(text, FRIEND_PLACEHOLDER) > 1)
    return { ok: false, reason: "friend_repeated" };
  if (/[{}]/.test(text.split(FRIEND_PLACEHOLDER).join("")))
    return { ok: false, reason: "stray_placeholder" };
  if (findBanned(text, BANNED_OPENER).length > 0) return { ok: false, reason: "banned_phrase" };
  const allowedDigits = new Set(digitRuns(ctx.memory ?? ""));
  if (digitRuns(text).some((run) => !allowedDigits.has(run)))
    return { ok: false, reason: "new_digits" };
  if (hasContactOrLink(text)) return { ok: false, reason: "contact_or_link" };
  if (ctx.lang === "hi" ? devanagariRatio(text) < HI_MIN_DEVANAGARI_RATIO : hasDevanagari(text)) {
    return { ok: false, reason: "wrong_script" };
  }
  for (const k of ctx.kept ?? []) {
    if (similarity(text, k) > NEAR_DUPLICATE_THRESHOLD)
      return { ok: false, reason: "near_duplicate" };
  }
  return { ok: true };
}

export function isValidOpener(text: string, ctx: OpenerContext): boolean {
  return validateOpener(text, ctx).ok;
}

/** Tone order for the three slots: the requested vibe first, then the others (§14.4 rule 9). */
export function toneOrder(vibe: DraftTone): [DraftTone, DraftTone, DraftTone] {
  const rest = DRAFT_TONES.filter((t) => t !== vibe);
  return [vibe, rest[0] ?? "warm", rest[1] ?? "funny"];
}

// ── Assembly ────────────────────────────────────────────────────────────────────────────────────────────────

export type DraftMode = "live" | "template" | "mock";

export interface AssembleInput {
  /** The model's parsed output, its raw JSON text, or null (refusal, timeout, error, budget spent). */
  readonly modelOutput: unknown;
  readonly req: Pick<DraftRequest, "lang" | "vibe"> & {
    readonly memory?: string | undefined;
    readonly includeCandleLink?: boolean | undefined;
  };
  /** `live` validates the model output; `template` ignores it; `mock` returns the fixed mock openers. */
  readonly mode: DraftMode;
  /** Seeds template choice, so retries can vary while tests stay deterministic. */
  readonly seed: number;
}

export interface AssembleResult {
  readonly openers: OpenerTriple;
  /** How many model openers were kept (0–3). */
  readonly aiKept: number;
  /** Why model openers were dropped (codes only, never text; safe to log). `malformed` = schema failure. */
  readonly dropped: readonly (OpenerDropReason | "malformed")[];
}

interface Slot {
  tone: DraftTone;
  opener: { text: string; tone: DraftTone; source: Opener["source"] } | null;
}

function parseModelOutput(modelOutput: unknown) {
  let value = modelOutput;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      return null;
    }
  }
  const parsed = OpenersSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Fills empty slots from templates. Returns false if some slot can't be filled. */
function fillFromTemplates(
  slots: Slot[],
  lang: Lang,
  ctx: Omit<OpenerContext, "kept" | "lang">,
  seed: number,
) {
  const usedTexts = slots.flatMap((s) => (s.opener ? [s.opener.text] : []));
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (!slot || slot.opener) continue;
    const candidates = templatesFor(lang, slot.tone, Number.MAX_SAFE_INTEGER, seed + i * 7919);
    const pick = candidates.find(
      (t) =>
        !usedTexts.includes(t.text) && isValidOpener(t.text, { ...ctx, lang, kept: usedTexts }),
    );
    if (!pick) return false;
    slot.opener = { text: pick.text, tone: pick.tone, source: "template" };
    usedTexts.push(pick.text);
  }
  return true;
}

function toTriple(slots: Slot[], lang: Lang): OpenerTriple {
  const ops = slots.map((s, i): Opener => {
    if (!s.opener) throw new Error("unfilled opener slot");
    return {
      id: `o${i + 1}`,
      text: s.opener.text,
      tone: s.opener.tone,
      language: lang,
      source: s.opener.source,
    };
  });
  const [a, b, c] = ops;
  if (!a || !b || !c) throw new Error("expected 3 openers");
  return [a, b, c];
}

/**
 * Turns whatever the model returned into exactly 3 valid openers (P-AI-a). Never throws for any `modelOutput`.
 * Kept model openers are labelled `ai`; replacements `template`; DRAFT_MODE=mock openers `mock`.
 */
export function assembleOpeners(input: AssembleInput): AssembleResult {
  const { req, mode, seed } = input;
  const lang = req.lang;
  if (mode === "mock") return { openers: mockOpeners(lang), aiKept: 0, dropped: [] };

  const ctx = { memory: req.memory, includeCandleLink: req.includeCandleLink === true };
  const tones = toneOrder(req.vibe);
  const slots: Slot[] = tones.map((tone) => ({ tone, opener: null }));
  const dropped: (OpenerDropReason | "malformed")[] = [];

  if (mode === "live") {
    const parsed = parseModelOutput(input.modelOutput);
    if (parsed === null) {
      if (input.modelOutput !== null && input.modelOutput !== undefined) dropped.push("malformed");
    } else {
      const kept: string[] = [];
      parsed.openers.forEach((item, i) => {
        const slot = slots[i];
        if (!slot) return;
        slot.tone = item.tone;
        const check: OpenerCheck =
          item.language !== lang
            ? { ok: false, reason: "wrong_language" }
            : validateOpener(item.text, { ...ctx, lang, kept });
        if (check.ok) {
          slot.opener = { text: item.text, tone: item.tone, source: "ai" };
          kept.push(item.text);
        } else {
          dropped.push(check.reason);
        }
      });
    }
  }

  // Fill from templates; if a kept model opener blocks every template (near-duplicates), give up model
  // openers from the last one backwards. With none kept, the template deck always fills (tested in P-AI-b).
  for (;;) {
    const attempt = slots.map((s) => ({ tone: s.tone, opener: s.opener ? { ...s.opener } : null }));
    if (fillFromTemplates(attempt, lang, ctx, seed)) {
      const aiKept = attempt.filter((s) => s.opener?.source === "ai").length;
      return { openers: toTriple(attempt, lang), aiKept, dropped };
    }
    const lastAi = [...slots].reverse().find((s) => s.opener !== null);
    if (!lastAi) throw new Error(`template deck cannot fill 3 openers for ${lang}`);
    lastAi.opener = null;
    dropped.push("near_duplicate");
  }
}

// ── Fixed openers ───────────────────────────────────────────────────────────────────────────────────────────

const MOCK: Readonly<Record<Lang, readonly [string, string, string]>> = {
  en: [
    "Hey {friend}, I was thinking about you today and realised how long it's been. How are things with you?",
    "Okay, I've officially been the worst at keeping in touch 😅 How's life treating you these days?",
    "A random memory popped up today and it made me smile. It's been way too long. What have you been up to?",
  ],
  hinglish: [
    "Hey {friend}! Kitna time ho gaya baat kiye. Aaj achanak tera khayal aaya, sab theek?",
    "Surprise! Main finally yaad aaya 😅 Bata, aajkal kya scene hai tera?",
    "Aaj purani baatein yaad aa gayi aur chehre pe smile aa gayi. Kaisa chal raha hai sab?",
  ],
  hi: [
    "नमस्ते {friend}! बहुत दिन हो गए, आज अचानक आपकी याद आई। सब कैसा चल रहा है?",
    "हाँ, मैं जानता हूँ, बहुत देर कर दी 😅 बताइए, आजकल क्या नया है?",
    "आज पुरानी यादें ताज़ा हो गईं और चेहरे पर मुस्कान आ गई। आजकल क्या चल रहा है?",
  ],
};
const FIXED_TONES: readonly [DraftTone, DraftTone, DraftTone] = ["warm", "funny", "nostalgic"];

/** DRAFT_MODE=mock (FR-AI-009): 3 fixed, deterministic openers per language. They pass the validator. */
export function mockOpeners(lang: Lang): OpenerTriple {
  const texts = MOCK[lang];
  const make = (i: 0 | 1 | 2): Opener => ({
    id: `o${i + 1}`,
    text: texts[i],
    tone: FIXED_TONES[i],
    language: lang,
    source: "mock",
  });
  return [make(0), make(1), make(2)];
}

/** The /demo ghost and memory chip (§17.3 beat 3). Fictional. */
export const DEMO_GHOST_NAME = "Riya";
export const DEMO_MEMORY = "college canteen";

/**
 * Pre-generated /demo drafts (FR-AI-010), labelled `cached` so the UI shows "cached example" (CP-AI-06).
 * English, Hinglish and a short one (§17.3 beat 4); written for the demo memory "college canteen".
 */
export function cachedDemoOpeners(): OpenerTriple {
  return [
    {
      id: "o1",
      text: "Our college canteen days popped into my head today, {friend}. It's been way too long. How are you doing?",
      tone: "warm",
      language: "en",
      source: "cached",
    },
    {
      id: "o2",
      text: "Yaar aaj achanak college canteen wale din yaad aa gaye. Kitna time ho gaya! Kaisi hai tu, kahan hai aajkal?",
      tone: "nostalgic",
      language: "hinglish",
      source: "cached",
    },
    {
      id: "o3",
      text: "Pretty sure I still haven't paid you back for that canteen chai 😅 How have you been?",
      tone: "funny",
      language: "en",
      source: "cached",
    },
  ];
}
