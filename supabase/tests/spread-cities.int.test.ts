// Validates: FR-SPREAD-010, FR-SPREAD-001
// City bubbles: GET /api/cities is an aggregate (city → band) over players who opted in, only for cities with at
// least 3 of them; /api/chain never carries a city, so a bubble can't be joined to a tree node. Needs the `citymap`
// flag on the server under test (apps/web/.env.local); skipped otherwise. City names here are fictional.
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { BASE, cei, newPlayer, resetRateLimits, type Player } from "./helpers";

const CITYMAP = (process.env.NEXT_PUBLIC_FLAGS ?? "").split(",").map((s) => s.trim()).includes("citymap");

/** A root tape as if the edge saw `city` (the header the platform sets; local servers trust it). */
async function rootIn(p: Player, city: string, cityOptIn: boolean) {
  const res = await fetch(`${BASE}/api/curse/root`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${p.token}`,
      "Content-Type": "application/json",
      "x-vercel-ip-city": encodeURIComponent(city),
    },
    body: JSON.stringify({ ageOk: true, cityOptIn, fromUsedInvite: false, clientEventId: cei() }),
  });
  expect(res.status).toBe(200);
  return ((await res.json()) as { node: { id: string } }).node;
}

async function cities(): Promise<{ cities: { city: string; band: number }[]; asOf: string }> {
  const res = await fetch(`${BASE}/api/cities`, { cache: "no-store" });
  expect(res.status).toBe(200);
  return res.json() as Promise<{ cities: { city: string; band: number }[]; asOf: string }>;
}

describe.skipIf(!CITYMAP)("city bubbles (FR-SPREAD-010)", () => {
  const tag = randomUUID().slice(0, 6);
  const reelton = `Reelton ${tag}`;
  const lanternBay = `Lantern Bay ${tag}`;

  beforeAll(async () => {
    await resetRateLimits();
  });

  it("shows a city only once 3 opted-in players share it, as a band, never an exact count", async () => {
    const ps = await Promise.all([0, 1, 2, 3, 4].map(() => newPlayer()));
    // Reelton: 2 opted in, then 1 more that opted out (not counted).
    await rootIn(ps[0]!, reelton, true);
    await rootIn(ps[1]!, reelton, true);
    await rootIn(ps[2]!, reelton, false);
    // Lantern Bay: 2 opted in.
    await rootIn(ps[3]!, lanternBay, true);
    await rootIn(ps[4]!, lanternBay, true);
    let out = await cities();
    expect(out.cities.map((c) => c.city)).not.toContain(reelton);
    expect(out.cities.map((c) => c.city)).not.toContain(lanternBay);

    const third = await newPlayer();
    await rootIn(third, reelton, true);
    out = await cities();
    expect(out.cities).toContainEqual({ city: reelton, band: 3 });
    expect(out.cities.map((c) => c.city)).not.toContain(lanternBay);
    for (const c of out.cities) expect(Object.keys(c).sort()).toEqual(["band", "city"]);
  });

  it("/api/chain never joins a city to a node", async () => {
    const res = await fetch(`${BASE}/api/chain?since=${encodeURIComponent(new Date(Date.now() - 10 * 60_000).toISOString())}`, { cache: "no-store" });
    expect(res.status).toBe(200);
    const text = await res.text();
    const body = JSON.parse(text) as { cols: Record<string, unknown[]> };
    expect(Object.keys(body.cols)).not.toContain("city");
    expect(text).not.toContain(reelton);
    expect(text).not.toContain(lanternBay);
  });
});
