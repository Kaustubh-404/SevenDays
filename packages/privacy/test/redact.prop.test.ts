// Validates: FR-AI-002, FR-AI-008, FR-PRIV-008, P-PRIV-b
// P-PRIV-b (and the §14.3 statement): for arbitrary names (Latin, Devanagari, Tamil, Arabic, emoji,
// multi-word), phone formats and memories, the redacted memory contains no name token of ≥ 3 letters, no run of
// 7+ digits, no email or URL, is ≤ 160 characters, is a fixed point, and restore(redact(x)) puts the name back
// exactly where `{friend}` appeared. The draft payload contains `{friend}` and never the name.
import { DraftRequest, containsPii } from "@sd/contracts";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  NAME_FIXTURES,
  buildDraftPayload,
  foldToken,
  nameTokens,
  redactMemory,
  restoreOpener,
} from "../src/index";

const ALPHABETS = [
  "abcdefghijklmnopqrstuvwxyz",
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  "अआइईउऊएओकखगघचजटडतदनपबभमयरलवशसह",
  "கஙசஞடணதநபமயரலவழளறன",
  "ابتثجحخدذرزسشصضطظعغفقكلمنهوي",
];
const token = fc
  .constantFrom(...ALPHABETS)
  .chain((alpha) => fc.string({ unit: fc.constantFrom(...alpha), minLength: 3, maxLength: 10 }));
/** Names whose tokens are ≥ 3 letters, joined by single spaces: these round-trip exactly. */
const cleanName = fc.oneof(
  fc.constantFrom(
    NAME_FIXTURES.ascii,
    NAME_FIXTURES.devanagari,
    NAME_FIXTURES.tamil,
    NAME_FIXTURES.rtl,
    NAME_FIXTURES.multiWord,
  ),
  fc.array(token, { minLength: 1, maxLength: 3 }).map((ts) => ts.join(" ")),
);
/** Any name, including emoji, punctuation, short parts and phone/email-like names. */
const anyName = fc.oneof(
  cleanName,
  fc.constantFrom(...Object.values(NAME_FIXTURES)),
  fc.string({ maxLength: 40 }),
  fc.string({ unit: "grapheme", maxLength: 20 }),
  fc.tuple(cleanName, fc.constantFrom(" 🌸", "-ji", "!!", " Jr.", " 2")).map(([a, b]) => a + b),
);
const phone = fc.oneof(
  fc.constantFrom(
    "+91 98765 43210",
    "098-765-43210",
    "(555) 010-0134",
    "+1 (415) 555-0134",
    "98765 43210",
  ),
  fc.stringMatching(/^\+?\d[\d \-.()]{6,16}\d$/),
);
const safeWord = fc.constantFrom(
  "we",
  "had",
  "chai",
  "at",
  "college",
  "the",
  "rain",
  "बारिश",
  "में",
  "dosa",
  "!",
  "?",
  "—",
);
const noise = fc.oneof(
  safeWord,
  phone,
  fc.constantFrom(
    "mail me at old.self@example.com",
    "see www.example.com/x",
    "example.in",
    "2012",
    "9am",
  ),
  fc.string({ maxLength: 12 }),
);
const memoryWith = (name: string) =>
  fc
    .array(
      fc.oneof(
        noise,
        fc.constant(name),
        fc.constant(name.toUpperCase()),
        fc.constant(name.toLowerCase()),
      ),
      { maxLength: 14 },
    )
    .map((parts) => parts.join(" "));

/** Words of `text` (letters/marks/digits runs), case-folded, with `{friend}` blanked out. */
function words(text: string): Set<string> {
  return new Set(foldToken(text.split("{friend}").join(" ")).split(/[^\p{L}\p{M}\p{N}]+/u));
}

describe("P-PRIV-b: redaction", () => {
  it("leaves no name token, number, email or URL; stays ≤ 160; is idempotent", () => {
    fc.assert(
      fc.property(
        anyName.chain((n) =>
          fc.tuple(fc.constant(n), fc.option(phone, { nil: undefined }), memoryWith(n)),
        ),
        ([name, ph, memory]) => {
          const out = redactMemory({ name, phone: ph, memory });
          const ws = words(out);
          for (const t of nameTokens(name))
            expect(ws.has(foldToken(t)), `${t} in ${out}`).toBe(false);
          expect(containsPii(out), out).toBe(false);
          expect(out.length).toBeLessThanOrEqual(160);
          expect(redactMemory({ name, phone: ph, memory: out })).toBe(out);
        },
      ),
    );
  });

  it("round-trips: restore(redact(prefix + name + suffix)) = original, with exactly one {friend}", () => {
    const plain = fc.constantFrom(
      "we",
      "had",
      "chai",
      "at",
      "college",
      "the",
      "rain",
      "बारिश",
      "में",
      "dosa",
    );
    const words3 = fc.array(plain, { maxLength: 6 }).map((ws) => ws.join(" "));
    fc.assert(
      fc.property(cleanName, words3, words3, (name, pre, post) => {
        const tokens = new Set(nameTokens(name).map(foldToken));
        fc.pre([...words(pre), ...words(post)].every((w) => !tokens.has(w)));
        const memory = [pre, name, post].filter((s) => s !== "").join(" ");
        fc.pre(memory.length <= 160);
        const out = redactMemory({ name, memory });
        expect(out.split("{friend}").length - 1).toBe(1);
        expect(restoreOpener(out, name)).toBe(memory);
      }),
    );
  });

  it("the draft payload carries {friend}, never the name, and is a valid DraftRequest", () => {
    fc.assert(
      fc.property(cleanName, fc.uuid({ version: 4 }), fc.boolean(), (name, nodeId, candle) => {
        // A name equal to a word of the payload's own vocabulary ("gap", "lang", "warm", "canteen"…) can't be
        // told apart from it; the chokepoint blocks such a request (a false positive, never a leak).
        const vocab = words(
          JSON.stringify({
            nodeId,
            lang: "en",
            vibe: "warm",
            howWeKnew: "college",
            gap: "3-10y",
            memory: "{friend} and the canteen chai",
            includeCandleLink: candle,
          }),
        );
        fc.pre(nameTokens(name).every((t) => !vocab.has(foldToken(t))));
        const req = buildDraftPayload({
          nodeId,
          lang: "en",
          vibe: "warm",
          howWeKnew: "college",
          gap: "3-10y",
          ghost: { name },
          memory: `${name} and the canteen chai`,
          includeCandleLink: candle,
        });
        expect(DraftRequest.safeParse(req).success).toBe(true);
        expect(req.memory).toBe("{friend} and the canteen chai");
        const json = JSON.stringify(req);
        const ws = words(json);
        for (const t of nameTokens(name)) expect(ws.has(foldToken(t))).toBe(false);
      }),
    );
  });
});
