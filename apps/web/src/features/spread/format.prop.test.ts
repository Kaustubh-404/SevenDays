// Validates: FR-SPREAD-004, FR-A11Y-003 | UIP-07
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { countValue, formatCount } from "./format";

const LOCALES = ["en-IN", "en-US", "hi-IN"] as const;

describe("UIP-07 one number format", () => {
  it("for any non-negative integer: no leading zeros, the locale's grouping, and the digits round-trip", () => {
    fc.assert(
      fc.property(
        fc.nat({ max: Number.MAX_SAFE_INTEGER }),
        fc.constantFrom(...LOCALES),
        (n, locale) => {
          const out = formatCount(n, locale);
          expect(out).toBe(new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(n));
          const digits = out.replace(/[^\d]/g, "");
          expect(digits).toBe(String(n));
          if (n > 0) expect(digits.startsWith("0")).toBe(false);
        },
      ),
    );
  });

  it("en-IN groups in lakhs and crores", () => {
    expect(formatCount(0)).toBe("0");
    expect(formatCount(12)).toBe("12");
    expect(formatCount(134)).toBe("134");
    expect(formatCount(1234)).toBe("1,234");
    expect(formatCount(123456)).toBe("1,23,456");
    expect(formatCount(12345678)).toBe("1,23,45,678");
    expect(formatCount(123456, "en-US")).toBe("123,456");
  });

  it("NaN, infinities and negatives show 0; fractions are floored", () => {
    fc.assert(
      fc.property(fc.double(), (x) => {
        const v = countValue(x);
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
        if (!Number.isFinite(x) || x <= 0) expect(formatCount(x)).toBe("0");
        else expect(v).toBe(Math.floor(x));
      }),
    );
  });
});
