// GET /api/stats [public] — the §7.4 counters (demo and bots always excluded). CDN-cached 5 s.
import { statsFromRow } from "@sd/contracts";
import { route } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";
import { fail } from "@/lib/server/errors";

export const GET = route(
  { name: "stats", auth: "public", cache: "public-short", limits: ({ ip }) => [per.min(`stats:ip:${ip}`, 120)] },
  async () => {
    const { data, error } = await db().from("stats").select("*").eq("id", 1).single();
    if (error || !data) return fail("internal");
    return statsFromRow(data as Record<string, unknown>);
  },
);
