// Fitting simulator rates to the public counters (`GET /api/stats`, §7.4). Pure.
import type { StatsDto } from "@sd/contracts";
import type { PassDist, SimParams } from "./sim";
import { DEFAULT_PARAMS } from "./sim";
import { Z90 } from "./rng";

export type StatsLike = Pick<
  StatsDto,
  | "cursed"
  | "passed"
  | "lifted"
  | "reachedOut"
  | "repliesSelf"
  | "repliesVerified"
  | "ghostsJoined"
  | "bonds"
>;

export type Estimate = { est: number; lo: number; hi: number };
export type FitResult = {
  kind: "seven-days-sim-fit";
  r: Estimate;
  open: Estimate & { source: "observed" | "prior" };
  passRate: Estimate;
  lift: Estimate;
  reply: Estimate;
  bond: Estimate;
  /** Parameters for `sim run` / `sim plan --observed`. */
  params: Pick<SimParams, "openRate" | "passDist" | "liftRate" | "replyRate" | "bondRate">;
  notes: string[];
};

/** Wilson score interval at the 80% level (z = 1.2816). */
export function wilson(successes: number, n: number, z = Z90): Estimate {
  if (n <= 0) return { est: 0, lo: 0, hi: 1 };
  const k = Math.min(Math.max(successes, 0), n);
  const p = k / n;
  const z2 = z * z;
  const centre = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { est: p, lo: Math.max(0, centre - half), hi: Math.min(1, centre + half) };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * Fits rates from the counters:
 * - R = passed / cursed (each claimed pass is one child; with roots = cursed − passed − ghosts,
 *   this is also 1 − roots/cursed, the branching-process estimate). 80% interval from a Poisson
 *   count on `passed`.
 * - open = claimed seeds / seeds sent when `seedsSent` is known; otherwise the prior (0.7), since
 *   the public counters only identify the product p_open × E[passes].
 * - pass rate = (R / open) / E[passes | passer], keeping the prior's 1.8 passes per passer and its
 *   p1:p2:p3 shape.
 * - lift = lifted / cursed; reply = replies / lifted; bond = bonds / lifted (Wilson 80%).
 */
export function fitFromStats(
  stats: StatsLike,
  opts: { seedsSent?: number; prior?: Pick<SimParams, "openRate" | "passDist"> } = {},
): FitResult {
  const prior = opts.prior ?? DEFAULT_PARAMS;
  const notes: string[] = [];
  const cursed = Math.max(0, stats.cursed);
  const passed = Math.max(0, stats.passed);

  const rEst = cursed > 0 ? passed / cursed : 0;
  const r: Estimate =
    cursed === 0
      ? { est: 0, lo: 0, hi: 0 }
      : passed === 0
        ? { est: 0, lo: 0, hi: -Math.log(0.1) / cursed }
        : {
            est: rEst,
            lo: rEst * Math.exp(-Z90 / Math.sqrt(passed)),
            hi: rEst * Math.exp(Z90 / Math.sqrt(passed)),
          };

  const roots = Math.max(0, cursed - passed - Math.max(0, stats.ghostsJoined));
  let open: FitResult["open"];
  if (opts.seedsSent !== undefined && opts.seedsSent > 0) {
    open = { ...wilson(Math.min(roots, opts.seedsSent), opts.seedsSent), source: "observed" };
    if (roots > opts.seedsSent)
      notes.push(
        "more roots than seeds sent (orphan restarts count as roots); open rate capped at 1",
      );
  } else {
    open = { est: prior.openRate, lo: prior.openRate, hi: prior.openRate, source: "prior" };
    notes.push(
      "open and pass rates are not separately identifiable from /api/stats; open held at the prior (pass --seeds-sent to estimate it)",
    );
  }

  const [p0, p1, p2, p3] = prior.passDist;
  const passersPrior = 1 - p0;
  const perPasser = passersPrior > 0 ? (p1 + 2 * p2 + 3 * p3) / passersPrior : 1.8;
  const passRateOf = (rr: number, o: number) => (o > 0 ? clamp01(rr / o / perPasser) : 0);
  const passRate: Estimate = {
    est: passRateOf(r.est, open.est),
    lo: passRateOf(r.lo, open.hi),
    hi: passRateOf(r.hi, open.lo),
  };
  const shape =
    passersPrior > 0 ? [p1 / passersPrior, p2 / passersPrior, p3 / passersPrior] : [1, 0, 0];
  const pp = passRate.est;
  const passDist: PassDist = [1 - pp, pp * shape[0]!, pp * shape[1]!, pp * shape[2]!];

  const lifted = Math.max(0, stats.lifted);
  const lift = wilson(lifted, cursed);
  const reply = wilson(stats.repliesSelf + stats.repliesVerified, lifted);
  const bond = wilson(Math.min(stats.bonds, lifted), lifted);
  if (stats.bonds > lifted)
    notes.push("more bonds than lifts (bonds also come from Haunt invites); bond rate capped at 1");
  notes.push(
    "while chains are still running, recent nodes have not passed or lifted yet, so R, lift, reply and bond are lower bounds",
  );

  return {
    kind: "seven-days-sim-fit",
    r,
    open,
    passRate,
    lift,
    reply,
    bond,
    params: {
      openRate: open.est,
      passDist,
      liftRate: lift.est,
      replyRate: reply.est,
      bondRate: bond.est,
    },
    notes,
  };
}

/** Accepts a saved fit (`sim fit --out`) or a raw `/api/stats` body; returns simulator params. */
export function paramsFromObserved(
  json: unknown,
  opts: { seedsSent?: number } = {},
): { params: Partial<SimParams>; fit: FitResult } {
  if (isFit(json)) return { params: json.params, fit: json };
  const stats = asStats(json);
  const fit = fitFromStats(stats, opts);
  return { params: fit.params, fit };
}

function isFit(x: unknown): x is FitResult {
  return (
    typeof x === "object" && x !== null && (x as { kind?: unknown }).kind === "seven-days-sim-fit"
  );
}

/** Validates the counters we need from a `/api/stats` body. */
export function asStats(json: unknown): StatsLike {
  if (typeof json !== "object" || json === null) throw new TypeError("stats must be a JSON object");
  const o = json as Record<string, unknown>;
  const num = (k: string, fallback?: number): number => {
    const v = o[k];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v;
    if (fallback !== undefined) return fallback;
    throw new TypeError(`stats.${k} must be a non-negative number`);
  };
  return {
    cursed: num("cursed"),
    passed: num("passed"),
    lifted: num("lifted"),
    reachedOut: num("reachedOut", 0),
    repliesSelf: num("repliesSelf", 0),
    repliesVerified: num("repliesVerified", 0),
    ghostsJoined: num("ghostsJoined", 0),
    bonds: num("bonds", 0),
  };
}
