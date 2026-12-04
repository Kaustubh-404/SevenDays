// City bubbles for The Spread (FR-SPREAD-010, stretch): an aggregate over players who opted in to a city, never
// joined to tree nodes. Same population as the §7.4 `cities` counter (opted in, a city set, not a bot, not demo; k ≥ 3),
// so the number of bubbles always equals that counter. Each bubble carries a lower-bound band instead of an exact
// count, and bubbles are ordered by band then name, so a new player nudges nothing unless a city crosses a band.
import { CITY_BANDS, type CityBand, type CityBubble } from "@sd/contracts";
import { CITY_MIN_PLAYERS, type StatsPlayerRow } from "./stats";

export type CityPlayerRow = Pick<StatsPlayerRow, "isBot" | "isDemo" | "city" | "cityOptIn">;

/** The highest band `n` reaches, or null below k (`CITY_MIN_PLAYERS`). */
export function cityBand(n: number): CityBand | null {
  let out: CityBand | null = null;
  for (const b of CITY_BANDS) if (n >= b) out = b;
  return out;
}

/** Opted-in real players per city (the §7.4 `cities` population). */
export function optedInCityCounts(players: readonly CityPlayerRow[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const p of players) {
    if (!p.cityOptIn || p.city === null || p.isBot || p.isDemo) continue;
    counts.set(p.city, (counts.get(p.city) ?? 0) + 1);
  }
  return counts;
}

/** Bubbles for cities with at least `CITY_MIN_PLAYERS` real opted-in players: band, then name. */
export function cityBubbles(players: readonly CityPlayerRow[]): CityBubble[] {
  const out: CityBubble[] = [];
  for (const [city, n] of optedInCityCounts(players)) {
    if (n < CITY_MIN_PLAYERS || city.trim() === "") continue;
    const band = cityBand(n);
    if (band !== null) out.push({ city: city.slice(0, 60), band });
  }
  return out.sort((a, b) => b.band - a.band || (a.city < b.city ? -1 : a.city > b.city ? 1 : 0));
}
