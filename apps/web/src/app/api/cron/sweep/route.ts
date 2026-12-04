// POST /api/cron/sweep — every 5 minutes from pg_cron + pg_net with CRON_SECRET (FR-OPS-002, §13.5).
// One run at a time (lease, spec-decisions #18). Idempotent.
import { timingSafeEqual } from "node:crypto";
import { route, json } from "@/lib/server/handler";
import { db } from "@/lib/server/supabase";
import { env } from "@/lib/server/env";
import { fail } from "@/lib/server/errors";

export const maxDuration = 60;

function authorised(req: Request): boolean {
  const h = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${env().CRON_SECRET}`;
  const a = Buffer.from(h);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const POST = route({ name: "cron.sweep", auth: "public" }, async (c) => {
  if (!authorised(c.req)) return fail("unauthenticated");
  const { data: got } = await db().rpc("take_sweep_lease", { p_seconds: 240 });
  if (!got) return json({ skipped: "another sweep is running" }, { status: 202 });
  try {
    const { data, error } = await db().rpc("sweep_run", { p_now: c.now.toISOString() });
    if (error) return fail("internal");
    const res = data as Record<string, unknown> & { paths: string[] };
    const paths = (res.paths ?? []).filter(Boolean);
    for (let i = 0; i < paths.length; i += 100) {
      await db().storage.from("polaroids").remove(paths.slice(i, i + 100));
    }
    const { paths: _omit, ...counts } = res;
    return { ...counts, objectsRemoved: paths.length };
  } finally {
    await db().rpc("release_sweep_lease");
  }
});
