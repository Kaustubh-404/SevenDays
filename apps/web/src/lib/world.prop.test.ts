// Validates: FR-TAPE-005, FR-GHOST-002 | UIP-01, UIP-09 (ui-overhaul design.md)
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { curseLeft, staticLevel, worldFor, type CurseStep } from "./world";

const STEPS: CurseStep[] = ["status", "pass", "ghost", "draft", "send", "lift", "passes"];
const step = fc.constantFrom(...STEPS);
const warmRoute = fc.constantFrom("/r/abc", "/haunt", "/haunt/search", "/wall", "/wall/new", "/arcade", "/g/x", "/summons", "/s/x", "/u/riya", "/about");
const anyRoute = fc.oneof(warmRoute, fc.constantFrom("/", "/t/abc", "/curse", "/demo", "/spread", "/lab"), fc.string());

describe("UIP-01 world temperature follows the route table", () => {
  it("temp is in [0,1]; warm routes are 1; /t is 0", () => {
    fc.assert(
      fc.property(anyRoute, fc.option(step, { nil: undefined }), (path, s) => {
        const w = worldFor(path, s);
        expect(w.temp).toBeGreaterThanOrEqual(0);
        expect(w.temp).toBeLessThanOrEqual(1);
      }),
    );
    fc.assert(fc.property(warmRoute, fc.option(step, { nil: undefined }), (p, s) => {
      expect(worldFor(p, s)).toEqual({ temp: 1, world: "warm" });
    }));
    fc.assert(fc.property(fc.string({ maxLength: 12 }), (tok) => {
      expect(worldFor(`/t/${tok}`).temp).toBe(0);
    }));
  });
  it("the curse flow passes through twilight 0.15 → 0.5", () => {
    expect(["pass", "ghost", "draft", "send"].map((s) => worldFor("/curse", s as CurseStep).temp)).toEqual([0.15, 0.25, 0.4, 0.5]);
    expect(worldFor("/curse", "ghost").world).toBe("twilight");
    expect(worldFor("/curse", "lift").world).toBe("warm");
  });
});

describe("UIP-09 static only thins with kindness", () => {
  it("is in [0,1], non-increasing in step and typed characters, 0 in calm and from the lift on", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: STEPS.length - 1 }), fc.integer({ min: 0, max: STEPS.length - 1 }), fc.nat(60), fc.nat(60), (a, b, c, d) => {
        const [i, j] = a <= b ? [a, b] : [b, a];
        const [x, y] = c <= d ? [c, d] : [d, c];
        const l = staticLevel(STEPS[i], x);
        expect(l).toBeGreaterThanOrEqual(0);
        expect(l).toBeLessThanOrEqual(1);
        expect(staticLevel(STEPS[j], x)).toBeLessThanOrEqual(l);
        expect(staticLevel(STEPS[i], y)).toBeLessThanOrEqual(l);
        expect(staticLevel(STEPS[i], x, true)).toBe(0);
      }),
    );
    expect(staticLevel("lift", 0)).toBe(0);
    expect(staticLevel("passes", 0)).toBe(0);
    expect(curseLeft(1)).toBe(55);
    expect(curseLeft(0)).toBe(0);
  });
});
