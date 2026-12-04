// Validates: FR-CANDLE-003 | UIP-05 (ui-overhaul design.md; UI-H4-01, UI-H4-02)
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { at, validateTimeline } from "../timeline";
import { H4, H4_PUPPET, risenFlames } from "./h4";

describe("UIP-05 H4 matches the brief and respects the flash budget", () => {
  it("full and Calm variants are valid", () => {
    expect(validateTimeline(H4.full)).toEqual([]);
    expect(validateTimeline(H4.calm, { calm: true })).toEqual([]);
  });

  it("beats match the brief to the millisecond; Calm is an instant swap", () => {
    expect(H4.full.total).toBe(1300);
    const match = H4.full.steps.find((s) => s.target === "match")!;
    expect([match.at, match.ms]).toEqual([0, 300]);
    for (const target of ["flame", "puppet"]) {
      const s = H4.full.steps.find((x) => x.target === target)!;
      expect([s.at, s.at + s.ms]).toEqual([300, 900]);
    }
    const label = H4.full.steps.find((s) => s.target === "label")!;
    expect([label.at, label.at + label.ms]).toEqual([900, 1300]);
    expect(at(H4.full, "toast")).toBe(1300);
    expect(H4_PUPPET).toEqual({ from: { blur: 6, opacity: 0.15 }, to: { blur: 2, opacity: 0.6 } });
    expect(H4.calm.total).toBe(0);
    expect(H4.calm.steps.every((s) => s.at === 0 && s.ms === 0)).toBe(true);
  });

  it("risenFlames reports exactly the bonds whose flame rose by more than epsilon", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ id: fc.uuid(), before: fc.option(fc.double({ min: 0, max: 100, noNaN: true })), after: fc.double({ min: 0, max: 100, noNaN: true }) }), {
          maxLength: 20,
        }),
        (rows) => {
          const uniq = [...new Map(rows.map((r) => [r.id, r])).values()];
          const before = new Map(uniq.filter((r) => r.before !== null).map((r) => [r.id, r.before as number]));
          const out = risenFlames(before, uniq.map((r) => ({ id: r.id, flame: r.after })));
          for (const r of uniq) {
            const rose = r.before !== null && r.after - r.before > 1;
            expect(out.has(r.id)).toBe(rose);
            if (rose) expect(out.get(r.id)).toEqual({ from: r.before, to: r.after });
          }
        },
      ),
    );
  });
});
