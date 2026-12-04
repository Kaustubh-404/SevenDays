// Validates: FR-LINK-009, FR-GHOST-001
// §13.9 rule 4 as a property: for any opener and link, the wa.me URL is ≤ 2,000 characters, carries exactly the
// reported message, keeps the link whole, and only ever shortens the opener (a prefix plus "…").
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { WA_URL_MAX, fitWhatsAppUrl, wellFormed } from "../src/share-text";

const longText = fc
  .tuple(
    fc.string({ unit: "grapheme", minLength: 1, maxLength: 8 }),
    fc.integer({ min: 0, max: 900 }),
  )
  .map(([s, n]) => s.repeat(n));
const text = fc.oneof(
  fc.string({ maxLength: 300 }),
  longText,
  fc
    .tuple(longText, fc.constantFrom("\uD800", "\uDC00", "👻", "क्ष", " "))
    .map(([a, b]) => a + b + a),
);
const link = fc.oneof(
  fc.constant(""),
  fc.webUrl(),
  fc
    .tuple(fc.webUrl(), fc.string({ maxLength: 40 }))
    .map(([u, f]) => `${u}#f=${encodeURIComponent(wellFormed(f))}`),
  fc.webUrl().map((u) => `(someone remembered you 🕯 ${u})`),
);
const digits = fc.option(fc.stringMatching(/^\d{8,15}$/), { nil: undefined });

describe("fitWhatsAppUrl", () => {
  it("stays ≤ 2,000 characters, preserves the link and only trims the opener", () => {
    fc.assert(
      fc.property(text, link, digits, (t, l, d) => {
        const r = fitWhatsAppUrl(t, l, undefined, d);
        expect(r.url.length).toBeLessThanOrEqual(WA_URL_MAX);
        expect(r.url.startsWith(`https://wa.me/${d ?? ""}?text=`)).toBe(true);
        expect(decodeURIComponent(r.url.slice(r.url.indexOf("?text=") + 6))).toBe(
          wellFormed(r.message),
        );
        if (l !== "") expect(r.message.endsWith(l)).toBe(true);
        const sep = l === "" ? "" : "\n\n";
        const body =
          l === ""
            ? r.message
            : r.message.slice(0, Math.max(0, r.message.length - l.length - sep.length));
        if (!r.shortened) {
          expect(r.message).toBe(l === "" ? t : t === "" ? l : `${t}${sep}${l}`);
        } else if (body !== "") {
          expect(body.endsWith("…")).toBe(true);
          expect(t.startsWith(body.slice(0, -1))).toBe(true);
        }
      }),
    );
  });
});
