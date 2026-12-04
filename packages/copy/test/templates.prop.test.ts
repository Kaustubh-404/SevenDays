// Validates: FR-AI-004, FR-AI-005, FR-AI-006, FR-AI-009, P-AI-b
// P-AI-b: every template and every mock opener passes the validator, for any memory hint and with or without a
// candle link; templatesFor is deterministic and returns distinct same-language templates, tone first.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { TEMPLATES, templatesFor } from "../src/templates";
import { mockOpeners, validateOpener } from "../src/opener-validator";

const LANG = fc.constantFrom("en" as const, "hinglish" as const, "hi" as const);
const TONE = fc.constantFrom("warm" as const, "funny" as const, "nostalgic" as const);

describe("P-AI-b", () => {
  it("every template passes the validator for any memory and link setting", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...TEMPLATES),
        fc.option(fc.string({ maxLength: 160 }), { nil: undefined }),
        fc.boolean(),
        (tpl, memory, link) => {
          expect(
            validateOpener(tpl.text, { lang: tpl.lang, memory, includeCandleLink: link }),
          ).toEqual({ ok: true });
        },
      ),
    );
  });

  it("every mock opener passes the validator, in order, as one response", () => {
    fc.assert(
      fc.property(
        LANG,
        fc.option(fc.string({ maxLength: 160 }), { nil: undefined }),
        fc.boolean(),
        (lang, memory, link) => {
          const kept: string[] = [];
          for (const o of mockOpeners(lang)) {
            expect(validateOpener(o.text, { lang, memory, includeCandleLink: link, kept })).toEqual(
              { ok: true },
            );
            kept.push(o.text);
          }
        },
      ),
    );
  });

  it("templatesFor returns distinct templates of the language, requested tone first, deterministically", () => {
    fc.assert(
      fc.property(
        LANG,
        TONE,
        fc.integer({ min: 0, max: 20 }),
        fc.integer(),
        (lang, tone, n, seed) => {
          const got = templatesFor(lang, tone, n, seed);
          const inLang = TEMPLATES.filter((t) => t.lang === lang);
          expect(got).toHaveLength(Math.min(n, inLang.length));
          expect(new Set(got.map((t) => t.id)).size).toBe(got.length);
          expect(got.every((t) => t.lang === lang)).toBe(true);
          const firstOther = got.findIndex((t) => t.tone !== tone);
          if (firstOther >= 0)
            expect(got.slice(firstOther).every((t) => t.tone !== tone)).toBe(true);
          expect(templatesFor(lang, tone, n, seed)).toEqual(got);
        },
      ),
    );
  });
});
