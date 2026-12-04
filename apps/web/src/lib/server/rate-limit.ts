import "server-only";
import { db } from "./supabase";
import { ApiError } from "./errors";

export type Limit = { key: string; windowSec: number; max: number };
export type LimitResult = { limit: number; remaining: number; resetSec: number };

/**
 * Preview/CI only: `RATE_LIMIT_SCALE` (an integer 1–100) multiplies every limit so an E2E run from one runner IP fits
 * (docs/spec-decisions.md #53). Ignored in production, whatever the env says.
 */
export function limitScale(env: Record<string, string | undefined> = process.env): number {
  if (env.VERCEL_ENV === "production") return 1;
  const n = Number(env.RATE_LIMIT_SCALE ?? "1");
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : 1;
}

/** Atomic fixed-window counters via the rate_limit_hit RPC (§12.2). Throws 429 with the §13.1.5 headers. */
export async function enforceLimits(limits: Limit[]): Promise<LimitResult | null> {
  let tightest: LimitResult | null = null;
  const scale = limitScale();
  for (const raw of limits) {
    const l = scale === 1 ? raw : { ...raw, max: raw.max * scale };
    const { data, error } = await db().rpc("rate_limit_hit", {
      p_key: l.key,
      p_window_s: l.windowSec,
      p_lim: l.max,
    });
    if (error) throw new ApiError("internal");
    const row = (Array.isArray(data) ? data[0] : data) as { allowed: boolean; remaining: number; reset_at: string };
    const resetSec = Math.max(0, Math.ceil((Date.parse(row.reset_at) - Date.now()) / 1000));
    const res = { limit: l.max, remaining: row.remaining, resetSec };
    if (!row.allowed) {
      throw new ApiError("rate_limited", undefined, {
        "RateLimit-Limit": String(l.max),
        "RateLimit-Remaining": "0",
        "RateLimit-Reset": String(resetSec),
        "Retry-After": String(resetSec),
      });
    }
    if (!tightest || res.remaining < tightest.remaining) tightest = res;
  }
  return tightest;
}

export const per = {
  min: (key: string, max: number): Limit => ({ key, windowSec: 60, max }),
  hour: (key: string, max: number): Limit => ({ key, windowSec: 3600, max }),
  day: (key: string, max: number): Limit => ({ key, windowSec: 86400, max }),
};
