// Validates: FR-SPREAD-010, FR-SPREAD-004
// City bubbles are an aggregate over opted-in real players (k ≥ 3), never joined to tree nodes: their number equals the
// §7.4 `cities` counter, each band is a true lower bound, and nothing about who joined (order, demo, bots, opt-outs)
// changes the output.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CITY_BANDS, CitiesResponse } from "@sd/contracts";
import { cityBand, cityBubbles, optedInCityCounts, type CityPlayerRow } from "./cities";
import { CITY_MIN_PLAYERS, statsProjection } from "./stats";

const CITIES = ["Pune", "Austin", "Delhi", "Lisbon", "Mysuru"] as const;
const playerArb = fc.record({
  isBot: fc.boolean(),
  isDemo: fc.boolean(),
  city: fc.option(fc.constantFrom(...CITIES), { nil: null }),
  cityOptIn: fc.boolean(),
});
/** Mostly real opted-in players, so cities actually cross k and the bands. */
const realArb = fc.record({
  isBot: fc.constant(false),
  isDemo: fc.constant(false),
  city: fc.constantFrom(...CITIES),
  cityOptIn: fc.constant(true),
});
const playersArb = fc
  .tuple(fc.array(playerArb, { maxLength: 40 }), fc.array(realArb, { maxLength: 160 }))
  .map(([a, b]) => [...a, ...b]);

const asStatsPlayers = (ps: readonly CityPlayerRow[]) => ps.map((p, i) => ({ id: `p-${i}`, ...p }));

describe("city bubbles (FR-SPREAD-010)", () => {
  it("one bubble per city counted by the §7.4 `cities` counter", () => {
    fc.assert(
      fc.property(playersArb, (ps) => {
        const stats = statsProjection({ nodes: [], invites: [], ghostLinks: [], bonds: [], rooms: [], players: asStatsPlayers(ps) });
        expect(cityBubbles(ps)).toHaveLength(stats.cities);
      }),
    );
  });

  it("only cities with ≥ 3 real opted-in players, each band a true lower bound, valid on the wire", () => {
    fc.assert(
      fc.property(playersArb, (ps) => {
        const counts = optedInCityCounts(ps);
        const out = cityBubbles(ps);
        for (const b of out) {
          const n = counts.get(b.city) ?? 0;
          expect(n).toBeGreaterThanOrEqual(CITY_MIN_PLAYERS);
          expect(n).toBeGreaterThanOrEqual(b.band);
          const next = CITY_BANDS.find((x) => x > b.band);
          if (next !== undefined) expect(n).toBeLessThan(next);
        }
        expect(CitiesResponse.safeParse({ cities: out, asOf: "2026-12-02T12:00:00.000Z" }).success).toBe(true);
      }),
    );
  });

  it("is independent of join order and ignores demo, bot and opted-out players", () => {
    fc.assert(
      fc.property(playersArb, fc.array(playerArb, { maxLength: 30 }), (ps, noise) => {
        const ignored = noise.map((p, i) => ({ ...p, ...(i % 3 === 0 ? { isBot: true } : i % 3 === 1 ? { isDemo: true } : { cityOptIn: false }) }));
        const base = cityBubbles(ps);
        expect(cityBubbles([...ps].reverse())).toEqual(base);
        expect(cityBubbles([...ignored, ...ps, ...ignored])).toEqual(base);
      }),
    );
  });

  it("orders by band (largest first), then name, never by exact count", () => {
    fc.assert(
      fc.property(playersArb, (ps) => {
        const out = cityBubbles(ps);
        for (let i = 1; i < out.length; i++) {
          const a = out[i - 1]!;
          const b = out[i]!;
          expect(a.band > b.band || (a.band === b.band && a.city < b.city)).toBe(true);
        }
      }),
    );
  });

  it("bands start at k", () => {
    expect(CITY_BANDS[0]).toBe(CITY_MIN_PLAYERS);
    expect([0, 2, 3, 9, 10, 24, 25, 99, 100, 5000].map(cityBand)).toEqual([null, null, 3, 3, 10, 10, 25, 25, 100, 100]);
  });
});
