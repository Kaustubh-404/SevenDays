// GET /api/cities [public] — city bubbles for The Spread (FR-SPREAD-010, stretch; spec-decisions #56). Behind the
// `citymap` flag (an empty list when it is off). An aggregate only: city → lower-bound band, for cities with at least
// 3 real players who opted in. Never node ids, times or exact counts, so a bubble can't be joined to a tree node.
// CDN-cached for 5 minutes, which also blurs when a city crosses a band.
import { cityBubbles, type CityPlayerRow } from "@sd/chain-core";
import type { CitiesResponse } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";
import { flagOn } from "@/lib/server/env";

const PAGE = 1000; // PostgREST max_rows
const MAX_PAGES = 100;

export const GET = route(
  { name: "cities", auth: "public", cache: "public-short", limits: ({ ip }) => [per.min(`cities:ip:${ip}`, 60)] },
  async (c): Promise<CitiesResponse> => {
    c.headers.set("Cache-Control", "public, s-maxage=300, stale-while-revalidate=600");
    if (!flagOn("citymap")) return { cities: [], asOf: c.now.toISOString() };
    const rows: CityPlayerRow[] = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const { data, error } = await db()
        .from("players")
        .select("city, city_opt_in, is_bot, is_demo")
        .eq("city_opt_in", true)
        .not("city", "is", null)
        .order("id", { ascending: true })
        .range(page * PAGE, page * PAGE + PAGE - 1);
      if (error) return fail("internal");
      const got = (data ?? []) as { city: string | null; city_opt_in: boolean; is_bot: boolean; is_demo: boolean }[];
      for (const r of got) rows.push({ city: r.city, cityOptIn: r.city_opt_in, isBot: r.is_bot, isDemo: r.is_demo });
      if (got.length < PAGE) break;
    }
    return { cities: cityBubbles(rows), asOf: c.now.toISOString() };
  },
);
