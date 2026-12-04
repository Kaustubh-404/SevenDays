// The chain simulator (§19.4, §21.1). It drives the real rules from @sd/chain-core (checkClaim,
// createNode, recordPass, nodeReducer), so a simulated chain can only do what the app allows: pass 1
// before the ghost step, passes 2–3 only after a lift, invites that expire after 7 days, lapses at
// the deadline. Pure and browser-safe: no node: imports, no clock reads, seeded randomness.
import type { ClaimableInvite, NodeRecord } from "@sd/chain-core";
import { checkClaim, createNode, nodeReducer, recordPass } from "@sd/chain-core";
import type { NodeState } from "@sd/contracts";
import { CURSE_MS, HOUR_MS, PASS_INVITE_TTL_MS } from "@sd/contracts";
import { Rng, lognormalCdf, mixSeed } from "./rng";

export type PassDist = readonly [number, number, number, number];

export type SimParams = {
  /** One-to-one seed links sent at hour 0. */
  seeds: number;
  /** P(a link sent to someone is opened and claimed). */
  openRate: number;
  /** P(a claimed node ends with 0, 1, 2, 3 passes). Passes 2–3 need a lift (the real rule). */
  passDist: PassDist;
  /** P(a claimed node lifts). Must lie in [p2 + p3, 1 − p0]; it is clamped there otherwise. */
  liftRate: number;
  /** P(the ghost replies, self-reported "yes" | lifted). */
  replyRate: number;
  /** P(a bond forms in The Haunt | lifted). */
  bondRate: number;
  /** Hours from a link being sent to its claim (log-normal): median and 90th percentile. */
  delayMedianH: number;
  delayP90H: number;
  horizonH: number;
  runs: number;
  rngSeed: number;
  /** Time-series step in hours (default: 4 h up to a 48 h horizon, else 12 h). */
  seriesStepH?: number;
  /** Safety cap on nodes per run (R > 1 explodes). */
  maxNodesPerRun?: number;
};

/** §19.4 / §21.1 priors: open 0.7, pass 0.5, 1.8 passes per passer → R = 0.63. */
export const DEFAULT_PARAMS: SimParams = {
  seeds: 24,
  openRate: 0.7,
  passDist: [0.5, 0.2, 0.2, 0.1],
  liftRate: 0.4,
  replyRate: 0.4,
  bondRate: 0.25,
  delayMedianH: 6,
  delayP90H: 18,
  horizonH: 32,
  runs: 2000,
  rngSeed: 1,
};

/** Timing assumptions that are not flags (hours). */
export const TIMING = {
  /** Pass 1 is shared a couple of minutes after the claim; passes 2–3 right after the lift. */
  passAfterH: 2 / 60,
  /** Claim → "I sent it": the happy path takes minutes, some return days later. */
  liftMedianH: 0.25,
  liftP90H: 12,
  /** Lift → "They replied". */
  replyMedianH: 6,
  replyP90H: 48,
  /** Lift → a bond in The Haunt. */
  bondMedianH: 12,
  bondP90H: 72,
} as const;

/** Day 2, 10:00 IST: the seed wave (§21.2). Only used to give the reducers real dates. */
export const SIM_EPOCH_MS = Date.UTC(2026, 11, 3, 4, 30);

const TTL_H = PASS_INVITE_TTL_MS / HOUR_MS;
const CURSE_H = CURSE_MS / HOUR_MS;
const LIVE_WINDOW_H = 12;

export type Checked = {
  params: SimParams;
  warnings: string[];
  liftGivenOnePass: number;
  effectiveLiftRate: number;
};

/** Validates and normalises parameters; returns warnings for anything adjusted. */
export function checkParams(input: Partial<SimParams> = {}): Checked {
  const p: SimParams = { ...DEFAULT_PARAMS, ...input };
  const warnings: string[] = [];
  const rate = (name: string, v: number) => {
    if (!Number.isFinite(v) || v < 0 || v > 1)
      throw new RangeError(`${name} must be between 0 and 1 (got ${v})`);
  };
  rate("open-rate", p.openRate);
  rate("lift-rate", p.liftRate);
  rate("reply-rate", p.replyRate);
  rate("bond-rate", p.bondRate);
  if (p.passDist.length !== 4 || p.passDist.some((x) => !Number.isFinite(x) || x < 0)) {
    throw new RangeError("pass-dist needs four non-negative numbers p0,p1,p2,p3");
  }
  const sum = p.passDist.reduce((a, b) => a + b, 0);
  if (Math.abs(sum - 1) > 0.02)
    throw new RangeError(`pass-dist must sum to 1 (got ${sum.toFixed(3)})`);
  if (Math.abs(sum - 1) > 1e-9) {
    p.passDist = p.passDist.map((x) => x / sum) as unknown as PassDist;
    warnings.push(`pass-dist normalised to sum to 1`);
  }
  if (!Number.isInteger(p.seeds) || p.seeds < 0)
    throw new RangeError("seeds must be a whole number ≥ 0");
  if (!Number.isInteger(p.runs) || p.runs < 1)
    throw new RangeError("runs must be a whole number ≥ 1");
  if (!(p.delayMedianH > 0) || !(p.delayP90H >= p.delayMedianH)) {
    throw new RangeError("delays need 0 < delay-median ≤ delay-p90");
  }
  if (!(p.horizonH > 0)) throw new RangeError("horizon-hours must be > 0");

  const [p0, p1, p2, p3] = p.passDist;
  const lo = p2 + p3;
  const hi = 1 - p0;
  let lift = p.liftRate;
  if (lift < lo - 1e-12) {
    warnings.push(
      `lift-rate ${lift.toFixed(2)} raised to ${lo.toFixed(2)}: passes 2–3 happen only after a lift, so at least p2+p3 of nodes lift`,
    );
    lift = lo;
  }
  if (lift > hi + 1e-12) {
    warnings.push(
      `lift-rate ${lift.toFixed(2)} lowered to ${hi.toFixed(2)}: a lift needs pass 1 first, so at most 1−p0 of nodes lift`,
    );
    lift = hi;
  }
  const liftGivenOnePass = p1 > 0 ? Math.min(1, Math.max(0, (lift - lo) / p1)) : 0;
  return { params: p, warnings, liftGivenOnePass, effectiveLiftRate: lo + p1 * liftGivenOnePass };
}

// ---------------------------------------------------------------------------------------------
// One run.

type EvKind = "claim" | "pass" | "warm" | "lift" | "reply" | "bond" | "deadline";
type Ev = { t: number; seq: number; kind: EvKind; node: number; invite: number; j: number };

class Heap {
  private items: Ev[] = [];
  get size(): number {
    return this.items.length;
  }
  all(): readonly Ev[] {
    return this.items;
  }
  peek(): Ev | undefined {
    return this.items[0];
  }
  private less(a: Ev, b: Ev): boolean {
    return a.t < b.t || (a.t === b.t && a.seq < b.seq);
  }
  push(e: Ev): void {
    const a = this.items;
    a.push(e);
    let i = a.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.less(a[i]!, a[parent]!)) break;
      [a[i], a[parent]] = [a[parent]!, a[i]!];
      i = parent;
    }
  }
  pop(): Ev | undefined {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0 && last !== undefined) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l]!, a[m]!)) m = l;
        if (r < a.length && this.less(a[r]!, a[m]!)) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m]!, a[i]!];
        i = m;
      }
    }
    return top;
  }
}

type SimNode = {
  rec: NodeRecord;
  root: number;
  parent: number;
  claimT: number;
  opens: boolean[];
  delays: number[];
};

export type TreeNode = { parent: number; state: NodeState; depth: number; root: number };

export type RunResult = {
  cursed: number;
  reachOuts: number;
  replies: number;
  bonds: number;
  maxDepth: number;
  liveChains: number;
  /** No claim can happen after the horizon. */
  extinct: boolean;
  /** Σ eventual claimed children over nodes claimed by the horizon, and that node count. */
  offspring: number;
  parents: number;
  /** Cursed count at each series checkpoint. */
  series: number[];
  /** Times the real rules refused a step the simulator attempted (expired invites excluded). */
  ruleRejections: number;
  expiredClaims: number;
  capped: boolean;
  tree?: TreeNode[];
};

export function seriesHours(p: SimParams): number[] {
  const step = p.seriesStepH ?? (p.horizonH <= 48 ? 4 : 12);
  const out: number[] = [];
  for (let h = 0; h < p.horizonH - 1e-9; h += step) out.push(h);
  out.push(p.horizonH);
  return out;
}

const dateAt = (h: number): Date => new Date(SIM_EPOCH_MS + Math.round(h * HOUR_MS));

/** Simulates run `index` of the parameter set (independent stream per run). */
export function simulateRun(c: Checked, index: number, keepTree = false): RunResult {
  const p = c.params;
  const rng = new Rng(mixSeed(p.rngSeed, index));
  const maxNodes = p.maxNodesPerRun ?? 20_000;
  const heap = new Heap();
  const nodes: SimNode[] = [];
  const invites: ClaimableInvite[] = [];
  const claimTimes: number[] = [];
  let seq = 0;
  const push = (t: number, kind: EvKind, node = -1, invite = -1, j = 0) =>
    heap.push({ t, seq: seq++, kind, node, invite, j });

  const out: RunResult = {
    cursed: 0,
    reachOuts: 0,
    replies: 0,
    bonds: 0,
    maxDepth: 0,
    liveChains: 0,
    extinct: true,
    offspring: 0,
    parents: 0,
    series: [],
    ruleRejections: 0,
    expiredClaims: 0,
    capped: false,
  };

  // Seeds: team-minted root links, sent at hour 0 (§21.2).
  for (let s = 0; s < p.seeds; s++) {
    invites.push({
      kind: "root",
      status: "open",
      claims: 0,
      maxClaims: 1,
      expiresAt: dateAt(TTL_H),
      creatorPlayerId: null,
    });
    if (rng.bool(p.openRate)) push(rng.lognormal(p.delayMedianH, p.delayP90H), "claim", -1, s);
  }

  const apply = (n: SimNode, t: number, ev: Parameters<typeof nodeReducer>[1]): boolean => {
    const r = nodeReducer(n.rec, ev, { now: dateAt(t) });
    if (!r.ok) {
      out.ruleRejections++;
      return false;
    }
    n.rec = r.state;
    return true;
  };

  for (;;) {
    const head = heap.peek();
    if (head === undefined || head.t > p.horizonH) break;
    const ev = heap.pop()!;
    const t = ev.t;
    switch (ev.kind) {
      case "claim": {
        if (nodes.length >= maxNodes) {
          out.capped = true;
          continue;
        }
        const inv = invites[ev.invite]!;
        const parent = ev.node >= 0 ? nodes[ev.node]! : null;
        const idx = nodes.length;
        const playerId = `p${idx}`;
        const code = checkClaim({
          invite: inv,
          claimerId: playerId,
          claimerHasActive: false,
          ancestorPlayerIds: parent === null ? [] : parent.rec.path.map((id) => `p${id.slice(1)}`),
          now: dateAt(t),
        });
        if (code !== null) {
          if (code === "invite_expired") out.expiredClaims++;
          else out.ruleRejections++;
          continue;
        }
        const created = createNode({
          kind: parent === null ? "root" : "claim",
          id: `n${idx}`,
          playerId,
          parent: parent?.rec ?? null,
          now: dateAt(t),
        });
        if (!created.ok) {
          out.ruleRejections++;
          continue;
        }
        inv.claims = 1;
        inv.status = "claimed";

        // Everything this person will do is drawn now, so pending claims are known at the horizon.
        const k = rng.categorical(p.passDist);
        const lift = k >= 2 ? true : k === 1 ? rng.bool(c.liftGivenOnePass) : false;
        const opens: boolean[] = [];
        const delays: number[] = [];
        for (let j = 0; j < k; j++) {
          opens.push(rng.bool(p.openRate));
          delays.push(rng.lognormal(p.delayMedianH, p.delayP90H));
        }
        const replies = lift && rng.bool(p.replyRate);
        const bonds = lift && rng.bool(p.bondRate);
        const node: SimNode = {
          rec: created.state,
          root: parent?.root ?? idx,
          parent: ev.node,
          claimT: t,
          opens,
          delays,
        };
        nodes.push(node);
        claimTimes.push(t);
        out.parents++;
        out.offspring += opens.filter((o, j) => o && (delays[j] ?? Infinity) < TTL_H).length;

        if (k >= 1) {
          push(t + TIMING.passAfterH, "pass", idx, -1, 1);
          push(t + TIMING.passAfterH + 1e-6, "warm", idx);
        }
        if (lift) {
          const liftT = Math.min(
            t + CURSE_H - 1,
            t + TIMING.passAfterH + 0.01 + rng.lognormal(TIMING.liftMedianH, TIMING.liftP90H),
          );
          push(liftT, "lift", idx);
          for (let j = 2; j <= k; j++)
            push(liftT + TIMING.passAfterH * (j - 1), "pass", idx, -1, j);
          if (replies)
            push(
              liftT + Math.min(29 * 24, rng.lognormal(TIMING.replyMedianH, TIMING.replyP90H)),
              "reply",
              idx,
            );
          if (bonds) push(liftT + rng.lognormal(TIMING.bondMedianH, TIMING.bondP90H), "bond", idx);
        } else {
          push(t + CURSE_H, "deadline", idx);
        }
        break;
      }
      case "pass": {
        const n = nodes[ev.node]!;
        const r = recordPass(n.rec);
        if (!r.ok) {
          out.ruleRejections++;
          break;
        }
        n.rec = r.state;
        invites.push({
          kind: "pass",
          status: "open",
          claims: 0,
          maxClaims: 1,
          expiresAt: dateAt(t + TTL_H),
          creatorPlayerId: n.rec.playerId,
        });
        if (n.opens[ev.j - 1] === true)
          push(t + n.delays[ev.j - 1]!, "claim", ev.node, invites.length - 1);
        break;
      }
      case "warm":
        apply(nodes[ev.node]!, t, { type: "warm" });
        break;
      case "lift": {
        const n = nodes[ev.node]!;
        if (apply(n, t, { type: "summon" }) && apply(n, t, { type: "reached_out" }))
          out.reachOuts++;
        break;
      }
      case "reply":
        if (apply(nodes[ev.node]!, t, { type: "ghost_replied", value: "yes" })) out.replies++;
        break;
      case "bond":
        out.bonds++;
        break;
      case "deadline":
        apply(nodes[ev.node]!, t, { type: "deadline" });
        break;
    }
  }

  // Pending claims after the horizon: queued claims, or passes whose link will be opened in time.
  out.extinct = !heap
    .all()
    .some(
      (e) =>
        e.kind === "claim" ||
        (e.kind === "pass" &&
          nodes[e.node]!.opens[e.j - 1] === true &&
          nodes[e.node]!.delays[e.j - 1]! < TTL_H),
    );
  out.cursed = nodes.length;
  for (const n of nodes) out.maxDepth = Math.max(out.maxDepth, n.rec.depth);
  const live = new Set<number>();
  for (const n of nodes) if (n.claimT > p.horizonH - LIVE_WINDOW_H) live.add(n.root);
  out.liveChains = live.size;
  out.series = seriesHours(p).map((h) => claimTimes.filter((ct) => ct <= h).length);
  if (keepTree) {
    out.tree = nodes.map((n) => ({
      parent: n.parent,
      state: n.rec.state,
      depth: n.rec.depth,
      root: n.root,
    }));
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Many runs.

export type Dist = { p10: number; p50: number; p90: number; mean: number };

/** Nearest-rank percentile of a sorted array. */
export function percentile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[rank]!;
}

export function dist(values: readonly number[]): Dist {
  const s = [...values].sort((a, b) => a - b);
  const mean = s.reduce((a, b) => a + b, 0) / Math.max(1, s.length);
  return { p10: percentile(s, 0.1), p50: percentile(s, 0.5), p90: percentile(s, 0.9), mean };
}

export type Theory = {
  /** R = p_open × Σ k·p_k × P(claimed before the 7-day link expiry). */
  r: number;
  /** P(every seed's chain eventually dies out), from the offspring generating function. */
  eventualExtinction: number;
  /** Expected eventual cursed count when R < 1: seeds × p_open' / (1 − R). */
  expectedEventualCursed: number | null;
};

export function theory(p: SimParams): Theory {
  const inTime = lognormalCdf(TTL_H, p.delayMedianH, p.delayP90H);
  const a = p.openRate * inTime;
  const meanPasses = p.passDist.reduce((acc, pk, k) => acc + k * pk, 0);
  const r = a * meanPasses;
  // q = f(q), f(s) = Σ p_k (1 − a + a s)^k; iterate from 0 to the smallest fixed point.
  let q = 0;
  for (let i = 0; i < 10_000; i++) {
    const next = p.passDist.reduce((acc, pk, k) => acc + pk * (1 - a + a * q) ** k, 0);
    if (Math.abs(next - q) < 1e-13) {
      q = next;
      break;
    }
    q = next;
  }
  const perSeed = 1 - a + a * q;
  return {
    r,
    eventualExtinction: perSeed ** p.seeds,
    expectedEventualCursed: r < 1 ? (p.seeds * a) / (1 - r) : null,
  };
}

export type SimSummary = {
  params: SimParams;
  warnings: string[];
  effectiveLiftRate: number;
  cursed: Dist;
  reachOuts: Dist;
  replies: Dist;
  bonds: Dist;
  maxDepth: Dist;
  liveChains: Dist;
  /** Share of runs with no claim possible after the horizon. */
  extinctByHorizon: number;
  theory: Theory;
  /** Mean offspring per claimed node, measured in the simulation. */
  rSimulated: number;
  series: { h: number; p10: number; p50: number; p90: number }[];
  typicalRun: { index: number; cursed: number; tree: TreeNode[] };
  ruleRejections: number;
  expiredClaims: number;
  cappedRuns: number;
};

export type RunMetrics = Omit<RunResult, "tree">;

/** All runs' metrics, without trees (used by `plan`). */
export function simulateMetrics(c: Checked): RunMetrics[] {
  const out: RunMetrics[] = [];
  for (let i = 0; i < c.params.runs; i++) out.push(simulateRun(c, i));
  return out;
}

/** Browser-safe entry point (the /lab page and the CLI). */
export function simulate(input: Partial<SimParams> = {}): SimSummary {
  const c = checkParams(input);
  const runs = simulateMetrics(c);
  const pick = (f: (r: RunMetrics) => number) => dist(runs.map(f));
  const cursed = pick((r) => r.cursed);
  const hours = seriesHours(c.params);
  const series = hours.map((h, i) => {
    const d = dist(runs.map((r) => r.series[i] ?? 0));
    return { h, p10: d.p10, p50: d.p50, p90: d.p90 };
  });
  // The typical run: cursed closest to the median (lowest index on ties), re-run with its tree.
  let best = 0;
  for (let i = 1; i < runs.length; i++) {
    if (Math.abs(runs[i]!.cursed - cursed.p50) < Math.abs(runs[best]!.cursed - cursed.p50))
      best = i;
  }
  const typical = simulateRun(c, best, true);
  const parents = runs.reduce((a, r) => a + r.parents, 0);
  return {
    params: c.params,
    warnings: c.warnings,
    effectiveLiftRate: c.effectiveLiftRate,
    cursed,
    reachOuts: pick((r) => r.reachOuts),
    replies: pick((r) => r.replies),
    bonds: pick((r) => r.bonds),
    maxDepth: pick((r) => r.maxDepth),
    liveChains: pick((r) => r.liveChains),
    extinctByHorizon: runs.filter((r) => r.extinct).length / runs.length,
    theory: theory(c.params),
    rSimulated: parents === 0 ? 0 : runs.reduce((a, r) => a + r.offspring, 0) / parents,
    series,
    typicalRun: { index: best, cursed: typical.cursed, tree: typical.tree ?? [] },
    ruleRejections: runs.reduce((a, r) => a + r.ruleRejections, 0),
    expiredClaims: runs.reduce((a, r) => a + r.expiredClaims, 0),
    cappedRuns: runs.filter((r) => r.capped).length,
  };
}

// ---------------------------------------------------------------------------------------------
// Planning: how many seeds reach a target with a given confidence.

export type PlanInput = {
  targetCursed: number;
  targetReachOuts: number;
  byHours: number;
  confidence: number;
  params?: Partial<SimParams>;
  maxSeeds?: number;
  /** Seed counts to tabulate alongside the answer (§21.1 table). */
  compare?: readonly number[];
};

export type PlanRow = {
  seeds: number;
  probability: number;
  cursedP50: number;
  reachOutsP50: number;
};
export type PlanResult = {
  seedsNeeded: number | null;
  rows: PlanRow[];
  params: SimParams;
  effectiveLiftRate: number;
  warnings: string[];
};

export function planSeeds(input: PlanInput): PlanResult {
  const base = checkParams({ ...input.params, horizonH: input.byHours });
  const cache = new Map<number, PlanRow>();
  const evaluate = (seeds: number): PlanRow => {
    const hit = cache.get(seeds);
    if (hit !== undefined) return hit;
    const runs = simulateMetrics({ ...base, params: { ...base.params, seeds } });
    const ok = runs.filter(
      (r) => r.cursed >= input.targetCursed && r.reachOuts >= input.targetReachOuts,
    ).length;
    const row = {
      seeds,
      probability: ok / runs.length,
      cursedP50: dist(runs.map((r) => r.cursed)).p50,
      reachOutsP50: dist(runs.map((r) => r.reachOuts)).p50,
    };
    cache.set(seeds, row);
    return row;
  };
  const maxSeeds = input.maxSeeds ?? 400;
  let hi = 1;
  while (hi <= maxSeeds && evaluate(hi).probability < input.confidence) hi *= 2;
  let seedsNeeded: number | null = null;
  if (hi <= maxSeeds || evaluate(maxSeeds).probability >= input.confidence) {
    hi = Math.min(hi, maxSeeds);
    let lo = Math.max(1, Math.floor(hi / 2));
    if (evaluate(lo).probability >= input.confidence) hi = lo;
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (evaluate(mid).probability >= input.confidence) hi = mid;
      else lo = mid;
    }
    seedsNeeded = hi;
  }
  const shown = new Set(input.compare ?? [9, 15, 24, 40]);
  if (seedsNeeded !== null) {
    shown.add(seedsNeeded);
    if (seedsNeeded > 1) shown.add(seedsNeeded - 1);
  }
  const rows = [...shown].sort((a, b) => a - b).map(evaluate);
  return {
    seedsNeeded,
    rows,
    params: base.params,
    effectiveLiftRate: base.effectiveLiftRate,
    warnings: base.warnings,
  };
}
