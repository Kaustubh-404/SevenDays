// GET /api/health [public] — touches the database (counts as activity for the free tier; FR-OPS-001/003).
import { route, json } from "@/lib/server/handler";
import { per } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";

export const GET = route(
  { name: "health", auth: "public", limits: ({ ip }) => [per.min(`health:ip:${ip}`, 60)] },
  async (c) => {
    const started = Date.now();
    const { error } = await db().from("stats").select("id").eq("id", 1).limit(1);
    if (error) return json({ ok: false, db: "down", time: c.now.toISOString() }, { status: 503 });
    return { ok: true, db: "ok", time: c.now.toISOString(), ms: Date.now() - started };
  },
);
