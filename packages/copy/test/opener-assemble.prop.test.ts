// Validates: FR-AI-004, FR-AI-005, FR-AI-006, P-AI-a
// P-AI-a: drafting is total. For arbitrary (fuzzed) model outputs — malformed JSON, refusals (null), wrong
// shapes, over-length, banned phrases, wrong script, duplicates, digits, links — assembleOpeners always returns
// exactly 3 openers that each pass the validator, in the requested language, with honest sources.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { TEMPLATES } from "../src/templates";
import {
  assembleOpeners,
  cachedDemoOpeners,
  mockOpeners,
  validateOpener,
} from "../src/opener-validator";

const LANG = fc.constantFrom("en" as const, "hinglish" as const, "hi" as const);
const TONE = fc.constantFrom("warm" as const, "funny" as const, "nostalgic" as const);

const SAMPLES: readonly string[] = [
  ...TEMPLATES.map((t) => t.text),
  ...(["en", "hinglish", "hi"] as const).flatMap((l) => mockOpeners(l).map((o) => o.text)),
  ...cachedDemoOpeners().map((o) => o.text),
  "Okay, I've officially been the worst at keeping in touch 😅 How's life treating you these days?",
  "Text me back or the curse will get you 👻 seriously, it has been way too long now.",
  "Why haven't you texted me in 3 years? I really thought we were closer than that.",
  "Dear friend, I hope this message finds you well and in good health. Regards.",
  "Hey {friend}, {friend}! Long time, how are you doing these days, all good?",
  "Hey {name}! It has been forever, how have you been doing these days?",
  "Found our old photos at https://example.com/album — how have you been lately?",
  "Ping me at riya.k@example.com or @riya_k, it has been way too long, really!",
  "Call me on 98765 43210 whenever you're free, it has been far too long!",
  "Remember the 2012 farewell? Feels like yesterday. How are you these days?",
  "Hey! आज याद आई, kaisa hai sab? Bahut time ho gaya yaar, sab theek?",
  "बहुत दिन हो गए बात किए, आज आपकी याद आई। कैसे हैं आप?",
  "Yaar, tu kabhi nahi likhta. Kyun nahi kiya message itne time se?",
  "Hi",
  "x".repeat(250),
];

const text = fc.oneof(
  fc.constantFrom(...SAMPLES),
  fc.tuple(fc.constantFrom(...SAMPLES), fc.string({ maxLength: 6 })).map(([a, b]) => a + b),
  fc
    .tuple(fc.constantFrom(...SAMPLES), fc.constantFrom(...SAMPLES))
    .map(([a, b]) => `${a} ${b}`.slice(0, 280)),
  fc.string({ maxLength: 300 }),
  fc.string({ unit: "grapheme", maxLength: 120 }),
);

const item = fc.record(
  { text, tone: fc.oneof(TONE, fc.string()), language: fc.oneof(LANG, fc.string()) },
  { requiredKeys: [] },
);
const wellShaped = fc.record({
  openers: fc.array(fc.record({ text, tone: TONE, language: LANG }), {
    minLength: 3,
    maxLength: 3,
  }),
});
const duplicates = fc.tuple(fc.constantFrom(...SAMPLES), TONE, LANG).map(([t, tone, language]) => ({
  openers: [0, 1, 2].map(() => ({ text: t, tone, language })),
}));
const modelOutput = fc.oneof(
  wellShaped,
  wellShaped.map((o) => JSON.stringify(o)),
  duplicates,
  fc.record({ openers: fc.array(item, { maxLength: 5 }) }),
  fc.constant(null),
  fc.constant(undefined),
  fc.string(),
  fc.string().map((s) => `{"openers": [${s}`),
  fc.anything(),
);

const req = fc.record({
  lang: LANG,
  vibe: TONE,
  memory: fc.option(
    fc.oneof(fc.string({ maxLength: 160 }), fc.constantFrom("the 2012 farewell", "hostel days")),
    {
      nil: undefined,
    },
  ),
  includeCandleLink: fc.boolean(),
});

describe("P-AI-a: assembleOpeners is total", () => {
  it("always returns exactly 3 valid openers with honest sources", () => {
    fc.assert(
      fc.property(
        modelOutput,
        req,
        fc.constantFrom("live" as const, "template" as const, "mock" as const),
        fc.integer(),
        (out, r, mode, seed) => {
          const res = assembleOpeners({ modelOutput: out, req: r, mode, seed });
          expect(res.openers).toHaveLength(3);
          expect(res.openers.map((o) => o.id)).toEqual(["o1", "o2", "o3"]);
          const kept: string[] = [];
          for (const o of res.openers) {
            expect(o.language).toBe(r.lang);
            const ctx = {
              lang: r.lang,
              memory: r.memory,
              includeCandleLink: r.includeCandleLink,
              kept,
            };
            expect(validateOpener(o.text, ctx)).toEqual({ ok: true });
            kept.push(o.text);
          }
          const sources = res.openers.map((o) => o.source);
          if (mode === "mock") expect(sources).toEqual(["mock", "mock", "mock"]);
          else expect(sources.every((s) => s === "ai" || s === "template")).toBe(true);
          if (mode !== "live") expect(sources).not.toContain("ai");
          expect(res.aiKept).toBe(sources.filter((s) => s === "ai").length);
          // An "ai" opener is verbatim model text; a "template" one is verbatim deck text.
          const deck = new Set(TEMPLATES.map((t) => t.text));
          for (const o of res.openers)
            if (o.source === "template") expect(deck.has(o.text)).toBe(true);
        },
      ),
    );
  });
});
