// Validates: FR-A11Y-001 | UIP-02 (ui-overhaul design.md): text never fades into darkness, at every --temp.
import { readFileSync } from "node:fs";
import path from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

const css = readFileSync(path.join(__dirname, "tokens.css"), "utf8");
const hex = (name: string): string => {
  const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(css);
  if (!m) throw new Error(`token --${name} not found`);
  return m[1]!;
};

type RGB = [number, number, number];
const toRgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as RGB;
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const unlin = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function toOklab([r, g, b]: RGB): RGB {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function fromOklab([L, a, b]: RGB): RGB {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const R = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const G = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const B = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  return [R, G, B].map((c) => Math.min(1, Math.max(0, unlin(c)))) as RGB;
}
/** color-mix(in oklab, a, b t%) */
const mix = (a: RGB, b: RGB, t: number): RGB => {
  const A = toOklab(a);
  const B = toOklab(b);
  return fromOklab([0, 1, 2].map((i) => A[i]! * (1 - t) + B[i]! * t) as RGB);
};
const lum = ([r, g, b]: RGB) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (x: RGB, y: RGB) => {
  const [a, b] = [lum(x), lum(y)].sort((p, q) => q - p) as [number, number];
  return (a + 0.05) / (b + 0.05);
};

describe("UIP-02 text keeps ≥ 4.5:1 at every --temp", () => {
  const coldVoid = toRgb(hex("cold-void"));
  const warmVoid = toRgb(hex("warm-void"));
  const coldSurface = toRgb(hex("cold-surface"));
  const warmSurface = toRgb(hex("warm-surface"));
  const bone = toRgb(hex("bone"));
  const boneDim = toRgb(hex("bone-dim"));
  it("bone and bone-dim on the mixed void and the mixed surface", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true }), (t) => {
        for (const bg of [mix(coldVoid, warmVoid, t), mix(coldSurface, warmSurface, t)]) {
          expect(ratio(bone, bg)).toBeGreaterThanOrEqual(4.5);
          expect(ratio(boneDim, bg)).toBeGreaterThanOrEqual(4.5);
        }
      }),
    );
  });
  it("ink and ink-soft on paper, paper-shade and kraft; ink on the lantern key", () => {
    const ink = toRgb(hex("ink"));
    const inkSoft = toRgb(hex("ink-soft"));
    for (const bg of ["paper", "paper-shade"].map((n) => toRgb(hex(n)))) {
      expect(ratio(ink, bg)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(inkSoft, bg)).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(ink, toRgb(hex("kraft")))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(ink, toRgb(hex("lantern")))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(toRgb(hex("stamp-red")), toRgb(hex("paper")))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(toRgb(hex("stamp-blue")), toRgb(hex("paper")))).toBeGreaterThanOrEqual(4.5);
  });
});
