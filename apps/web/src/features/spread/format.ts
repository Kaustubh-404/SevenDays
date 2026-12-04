// One number format for the Spread and every Odometer (docs/design/ui-brief.md §2.2, UIP-07): a whole count with the
// viewer locale's grouping and no leading zeros ("0134 next to 12" is banned). Pure.

const FORMATTERS = new Map<string, Intl.NumberFormat>();

function formatter(locale: string): Intl.NumberFormat {
  let f = FORMATTERS.get(locale);
  if (!f) {
    f = new Intl.NumberFormat(locale, { maximumFractionDigits: 0, useGrouping: true });
    FORMATTERS.set(locale, f);
  }
  return f;
}

/** The count as shown: an integer ≥ 0 (fractions are floored; NaN, ±Infinity and negatives show "0"). */
export function countValue(n: number): number {
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** `formatCount(123456)` → "1,23,456" (en-IN), "123,456" (en-US). */
export function formatCount(n: number, locale = "en-IN"): string {
  return formatter(locale).format(countValue(n));
}
