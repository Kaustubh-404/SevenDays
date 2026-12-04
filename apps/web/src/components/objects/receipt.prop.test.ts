// Validates: FR-PRIV-002, FR-AI-002 | UIP-08 (ui-overhaul design.md)
// UIP-08: for any ghost name and any draft request built by the real device-side redaction path
// (@sd/privacy buildDraftPayload → redactMemory, as DraftStep builds it), no "WHAT LEFT YOUR PHONE" receipt line
// carries the name or any 3+ letter token of it, and the name line is always the blank slot.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DRAFT_TONES, GAPS, HOW_WE_KNEW, LANGS, type DraftTone } from "@sd/contracts";
import { LANG_LABEL } from "@sd/copy";
import { CANARY, NAME_FIXTURES, buildDraftPayload, foldToken, nameTokens } from "@sd/privacy";
import { BLANK, receiptLines, type ReceiptLabels } from "./Receipt";

const TONE_WORD: Record<DraftTone, string> = {
  warm: "Warm",
  funny: "Funny",
  nostalgic: "Nostalgic",
};
const LABELS: ReceiptLabels = {
  language: "language",
  tone: "tone",
  memory: "memory",
  name: "name",
  noMemory: "none",
  langValue: LANG_LABEL,
  toneValue: TONE_WORD,
};

const ALPHABETS = [
  "abcdefghijklmnopqrstuvwxyz",
  "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  "अआइईउऊएओकखगघचजटडतदनपबभमयरलवशसह",
  "கஙசஞடணதநபமயரலவழளறன",
];
const token = fc
  .constantFrom(...ALPHABETS)
  .chain((alpha) => fc.string({ unit: fc.constantFrom(...alpha), minLength: 2, maxLength: 10 }));
const ghostName = fc.oneof(
  fc.constantFrom(
    CANARY.name,
    "Riya",
    "Meera 🌸",
    "आरव",
    "आरव शर्मा",
    ...Object.values(NAME_FIXTURES),
  ),
  fc.array(token, { minLength: 1, maxLength: 3 }).map((ts) => ts.join(" ")),
  fc.string({ unit: "grapheme", maxLength: 20 }),
);
const filler = fc.constantFrom(
  "we",
  "had",
  "chai",
  "at",
  "college",
  "the",
  "rain",
  "बारिश",
  "में",
  "canteen",
  "2012",
  "!",
);
const memoryWith = (name: string) =>
  fc
    .array(
      fc.oneof(
        filler,
        fc.constant(name),
        fc.constant(name.toUpperCase()),
        fc.constant(name.toLowerCase()),
      ),
      {
        maxLength: 12,
      },
    )
    .map((parts) => parts.join(" "));

/** Words of `text`, case-folded, with `{friend}` blanked out (as the privacy package's own property does). */
function words(text: string): Set<string> {
  return new Set(
    foldToken(text.split("{friend}").join(" "))
      .split(/[^\p{L}\p{M}\p{N}]+/u)
      .filter(Boolean),
  );
}

/**
 * The receipt's fixed vocabulary: printed keys and enum display words. A ghost called "Warm" or "Hinglish" can't be
 * told apart from the tone or language word, and printing that word reveals nothing about the ghost.
 */
const VOCAB = words(
  [
    ...Object.values(LABELS).filter((v): v is string => typeof v === "string"),
    ...Object.values(LANG_LABEL),
    ...Object.values(TONE_WORD),
  ].join(" "),
);

describe("UIP-08 the receipt prints only what the redacted request carries; the name is a blank", () => {
  it("no line value contains a 3+ letter token of the ghost's name; the name line is the blank", () => {
    fc.assert(
      fc.property(
        ghostName.chain((name) =>
          fc.record({
            name: fc.constant(name),
            memory: fc.option(memoryWith(name), { nil: undefined }),
            nodeId: fc.uuid({ version: 4 }),
            lang: fc.constantFrom(...LANGS),
            vibe: fc.constantFrom(...DRAFT_TONES),
            how: fc.constantFrom(...HOW_WE_KNEW),
            gap: fc.constantFrom(...GAPS),
            candle: fc.boolean(),
          }),
        ),
        ({ name, memory, nodeId, lang, vibe, how, gap, candle }) => {
          const req = buildDraftPayload({
            nodeId,
            lang,
            vibe,
            howWeKnew: how,
            gap,
            ghost: { name },
            memory,
            includeCandleLink: candle,
          });
          const lines = receiptLines(req, LABELS);
          const nameLine = lines.find((l) => l.k === LABELS.name);
          expect(nameLine?.blank).toBe(true);
          expect(nameLine?.v).toBe(BLANK);
          expect(lines.filter((l) => l.blank)).toHaveLength(1);

          const printed = lines.map((l) => String(l.v)).join("\n");
          const ws = words(printed);
          for (const t of nameTokens(name)) {
            const f = foldToken(t);
            if (VOCAB.has(f)) continue;
            expect(ws.has(f), `${t} printed in ${printed}`).toBe(false);
          }
          // The whole name never appears verbatim either (unless it is only receipt vocabulary or too short to be a token).
          const trimmed = name.trim();
          if (nameTokens(trimmed).some((t) => !VOCAB.has(foldToken(t))))
            expect(printed.toLowerCase().includes(trimmed.toLowerCase()), printed).toBe(false);
        },
      ),
      {
        // Regression (docs/pbt/2026-12-04-UIP-08.md): a name token glued to a digit is not redacted.
        examples: [
          [
            {
              name: "Riya2",
              memory: "Riya2 and I at the canteen",
              nodeId: "00000000-0000-4000-8000-000000000000",
              lang: "en",
              vibe: "warm",
              how: "college",
              gap: "<1y",
              candle: false,
            },
          ],
        ],
      },
    );
  });

  it("reads only lang, vibe and memory: extra keys on the object never reach a line", () => {
    fc.assert(
      fc.property(fc.constantFrom(...LANGS), fc.constantFrom(...DRAFT_TONES), (lang, vibe) => {
        const smuggled = { lang, vibe, ghostName: CANARY.name, phone: CANARY.phone } as const;
        const printed = receiptLines(smuggled, LABELS)
          .map((l) => String(l.v))
          .join("\n");
        expect(printed).not.toContain("Canary");
        expect(printed).not.toContain("99999");
        expect(printed).toContain(LABELS.noMemory);
      }),
    );
  });
});
