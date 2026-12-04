// Validates: FR-OPS-003
// Keep-alive on the free tier (§16.5): GET /api/health (a real database query, FR-OPS-001) is pinged by at least two
// independent schedulers, and each one alone would keep the database far inside Supabase's 7-day inactivity pause.
// Read from the deploy config each platform actually runs: apps/web/vercel.json (Vercel cron),
// .github/workflows/keepalive.yml (GitHub Actions schedule) and railway/keepalive/{railway.json,Dockerfile} (Railway
// cron). Whether a platform has the job switched on is an ops setting outside the repository (see the report).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../../../..");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
/** Supabase pauses a free-tier project after 7 days without activity. */
const PAUSE_AFTER_MS = 7 * 86_400_000;

/** Minutes of the day a 5-field cron fires at, for schedules that repeat every day (day/month/weekday fields `*`). */
function dailyFireMinutes(expr: string): number[] {
  const f = expr.trim().split(/\s+/);
  expect(f, `"${expr}" has 5 fields`).toHaveLength(5);
  expect(f.slice(2), `"${expr}" runs every day`).toEqual(["*", "*", "*"]);
  const field = (s: string, max: number): number[] => {
    const out = new Set<number>();
    for (const part of s.split(",")) {
      const m = /^(\*|\d+)(?:-(\d+))?(?:\/(\d+))?$/.exec(part);
      if (!m) throw new Error(`unsupported cron field "${s}" in "${expr}"`);
      const lo = m[1] === "*" ? 0 : Number(m[1]);
      const hi = m[2] !== undefined ? Number(m[2]) : m[1] === "*" || m[3] ? max : lo;
      const step = m[3] ? Number(m[3]) : 1;
      for (let v = lo; v <= hi; v += step) out.add(v);
    }
    const vals = [...out];
    expect(
      vals.every((v) => v >= 0 && v <= max),
      `"${s}" within 0–${max}`,
    ).toBe(true);
    return vals;
  };
  const minutes = field(f[0]!, 59);
  const hours = field(f[1]!, 23);
  return hours.flatMap((h) => minutes.map((m) => h * 60 + m)).sort((a, b) => a - b);
}

/** The longest gap between two runs of a daily-repeating cron, in ms. */
function maxGapMs(expr: string): number {
  const t = dailyFireMinutes(expr);
  expect(t.length).toBeGreaterThan(0);
  let gap = t[0]! + 1440 - t.at(-1)!;
  for (let i = 1; i < t.length; i++) gap = Math.max(gap, t[i]! - t[i - 1]!);
  return gap * 60_000;
}

type Scheduler = { name: string; schedule: string; target: string };

function vercelCron(): Scheduler[] {
  const cfg = JSON.parse(read("apps/web/vercel.json")) as {
    crons?: { path: string; schedule: string }[];
  };
  return (cfg.crons ?? []).map((c) => ({
    name: "Vercel cron",
    schedule: c.schedule,
    target: c.path,
  }));
}

function githubActions(): Scheduler[] {
  const yml = read(".github/workflows/keepalive.yml");
  const schedules = [...yml.matchAll(/^\s*-\s*cron:\s*["']([^"']+)["']\s*$/gm)].map((m) => m[1]!);
  // The job's request: `curl -f… "${PROD_URL%/}/api/health"` (-f fails the run on an HTTP error, so a paused DB shows).
  const target =
    /curl\s+-[a-zA-Z]*f[a-zA-Z]*\s[^\n]*"\$\{PROD_URL%\/\}(\/api\/health)"/.exec(yml)?.[1] ?? "";
  return schedules.map((s) => ({ name: "GitHub Actions", schedule: s, target }));
}

function railwayCron(): Scheduler[] {
  const cfg = JSON.parse(read("railway/keepalive/railway.json")) as {
    build?: { builder?: string; dockerfilePath?: string };
    deploy?: { cronSchedule?: string; restartPolicyType?: string };
  };
  const docker = read(join("railway/keepalive", cfg.build?.dockerfilePath ?? "Dockerfile"));
  const readme = read("railway/keepalive/README.md");
  // The container GETs $RAILWAY_HEALTH_URL with curl -f and fails loudly when the variable is missing.
  expect(docker).toMatch(/curl -[a-zA-Z]*f[a-zA-Z]*\b[^"]*\\"\$RAILWAY_HEALTH_URL\\"/);
  expect(docker).toMatch(/test -n \\"\$RAILWAY_HEALTH_URL\\" \|\| \{[^}]*exit 1/);
  // …and that variable is documented as the production /api/health URL.
  const target =
    /RAILWAY_HEALTH_URL`\s*=\s*`https:\/\/[^`]*?(\/api\/health)`/.exec(readme)?.[1] ?? "";
  // A cron job must exit and not be restarted in a loop.
  expect(cfg.deploy?.restartPolicyType).toBe("NEVER");
  return cfg.deploy?.cronSchedule
    ? [{ name: "Railway cron", schedule: cfg.deploy.cronSchedule, target }]
    : [];
}

describe("FR-OPS-003 keep the production database awake", () => {
  const all = [...vercelCron(), ...githubActions(), ...railwayCron()];
  const pinging = all.filter((s) => s.target === "/api/health");

  it("GET /api/health exists and queries the database", () => {
    const src = read("apps/web/src/app/api/health/route.ts");
    expect(src).toMatch(/export const GET\b/);
    expect(src).toMatch(/db\(\)\s*\.from\(/);
  });

  it("at least two independent schedulers ping /api/health", () => {
    const platforms = new Set(pinging.map((s) => s.name));
    expect(platforms.size, [...platforms].join(", ")).toBeGreaterThanOrEqual(2);
    // Today all three from §16.5 are configured.
    expect([...platforms].sort()).toEqual(["GitHub Actions", "Railway cron", "Vercel cron"]);
  });

  it("each scheduler alone pings at least daily (far inside the 7-day pause)", () => {
    for (const s of pinging) {
      const gap = maxGapMs(s.schedule);
      expect(gap, `${s.name} "${s.schedule}" longest gap`).toBeLessThanOrEqual(86_400_000);
      expect(gap).toBeLessThan(PAUSE_AFTER_MS);
    }
    // The documented cadence (§16.5): Vercel daily, GitHub twice a day, Railway every 6 hours.
    const gap = Object.fromEntries(pinging.map((s) => [s.name, maxGapMs(s.schedule)]));
    expect(gap).toEqual({
      "Vercel cron": 86_400_000,
      "GitHub Actions": 12 * 3_600_000,
      "Railway cron": 6 * 3_600_000,
    });
  });

  it("the cron parser reads what it claims to", () => {
    expect(dailyFireMinutes("0 3 * * *")).toEqual([180]);
    expect(dailyFireMinutes("17 */12 * * *")).toEqual([17, 737]);
    expect(maxGapMs("0 */6 * * *")).toBe(6 * 3_600_000);
    expect(maxGapMs("0 1,2 * * *")).toBe(23 * 3_600_000);
    expect(() => dailyFireMinutes("0 3 * * 1")).toThrow();
    expect(existsSync(join(ROOT, "apps/web/vercel.json"))).toBe(true);
  });
});
