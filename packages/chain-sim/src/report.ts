// Plain-text rendering of simulator output (CLI and copy-paste into docs). Pure.
import type { NodeState } from "@sd/contracts";
import type { Dist, PlanResult, SimParams, SimSummary, TreeNode } from "./sim";
import { TIMING } from "./sim";

const GLYPH: Record<NodeState, string> = {
  received: "○",
  warmed: "○",
  summoned: "○",
  rewound: "○",
  lifted: "●",
  lapsed: "◌",
  broken: "✕",
};
export const TREE_LEGEND =
  "● reached out (lifted) · ○ still cursed · ◌ lapsed (forgiven) · ✕ broken";

const f2 = (x: number) => x.toFixed(2);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export function describeParams(p: SimParams, effectiveLift: number, withSeeds = true): string[] {
  const [p0, p1, p2, p3] = p.passDist;
  const passers = 1 - p0;
  const ePass = passers > 0 ? (p1 + 2 * p2 + 3 * p3) / passers : 0;
  return [
    `${withSeeds ? `seeds ${p.seeds} · ` : ""}open ${f2(p.openRate)} · pass-dist ${p.passDist.map(f2).join(",")} ` +
      `(p_pass ${f2(passers)}, E[passes | passer] ${f2(ePass)})`,
    `lift ${f2(effectiveLift)} · reply ${f2(p.replyRate)} · bond ${f2(p.bondRate)} · ` +
      `link→claim delay median ${p.delayMedianH} h, p90 ${p.delayP90H} h`,
    `horizon ${p.horizonH} h · runs ${p.runs} · rng-seed ${p.rngSeed}`,
  ];
}

function sizes(tree: readonly TreeNode[]): Map<number, number[]> {
  const byRoot = new Map<number, number[]>();
  tree.forEach((n, i) => {
    const list = byRoot.get(n.root) ?? [];
    list.push(i);
    byRoot.set(n.root, list);
  });
  return byRoot;
}

/** Three representative chains of a run: the largest, a middle one and the smallest that spread. */
export function typicalRoots(tree: readonly TreeNode[]): number[] {
  const byRoot = [...sizes(tree).entries()].sort(
    (a, b) => b[1].length - a[1].length || a[0] - b[0],
  );
  const spread = byRoot.filter(([, members]) => members.length >= 2);
  const pool = spread.length > 0 ? spread : byRoot;
  const picks = [0, Math.floor((pool.length - 1) / 2), pool.length - 1];
  return [...new Set(picks)].map((i) => pool[i]?.[0]).filter((r): r is number => r !== undefined);
}

/** ASCII drawing of one chain (box-drawing branches), at most `maxLines` lines. */
export function renderTree(tree: readonly TreeNode[], root: number, maxLines = 24): string {
  const children = new Map<number, number[]>();
  tree.forEach((n, i) => {
    if (n.parent < 0) return;
    const list = children.get(n.parent) ?? [];
    list.push(i);
    children.set(n.parent, list);
  });
  const lines: string[] = [];
  let hidden = 0;
  const walk = (i: number, prefix: string, last: boolean, top: boolean) => {
    const n = tree[i]!;
    if (lines.length >= maxLines) {
      hidden++;
    } else {
      lines.push(
        top ? `${GLYPH[n.state]} seed` : `${prefix}${last ? "└── " : "├── "}${GLYPH[n.state]}`,
      );
    }
    const kids = children.get(i) ?? [];
    kids.forEach((k, idx) =>
      walk(k, top ? "" : prefix + (last ? "    " : "│   "), idx === kids.length - 1, false),
    );
  };
  walk(root, "", true, true);
  if (hidden > 0) lines.push(`… (+${hidden} more)`);
  return lines.join("\n");
}

function row(name: string, d: Dist): string {
  const n = (x: number) => String(Math.round(x)).padStart(5);
  return `${name.padEnd(34)}${n(d.p10)}${n(d.p50)}${n(d.p90)}${d.mean.toFixed(1).padStart(8)}`;
}

function bar(x: number, max: number, width = 30): string {
  const len = max > 0 ? Math.round((x / max) * width) : 0;
  return "█".repeat(len);
}

export function renderRun(s: SimSummary): string {
  const out: string[] = [];
  out.push("Seven Days chain-sim · run — SIMULATED from priors, not observed data");
  for (const l of describeParams(s.params, s.effectiveLiftRate)) out.push(`  ${l}`);
  for (const w of s.warnings) out.push(`  ! ${w}`);
  out.push("");
  out.push(
    `R (theory, p_open × Σk·p_k × P(claimed within 7 d)) = ${s.theory.r.toFixed(3)} · ` +
      `R (simulated mean offspring) = ${s.rSimulated.toFixed(3)}`,
  );
  out.push(
    `Extinct by the horizon: ${pct(s.extinctByHorizon)} of runs · ` +
      `eventual extinction of all ${s.params.seeds} seeds (branching theory): ${pct(s.theory.eventualExtinction)}` +
      (s.theory.r < 1 ? " (R < 1: every chain ends)" : "") +
      (s.theory.expectedEventualCursed === null
        ? ""
        : ` · expected eventual cursed ≈ ${s.theory.expectedEventualCursed.toFixed(0)}`),
  );
  out.push("");
  out.push(
    `${"by the horizon".padEnd(34)}${"p10".padStart(5)}${"p50".padStart(5)}${"p90".padStart(5)}${"mean".padStart(8)}`,
  );
  out.push(row("cursed", s.cursed));
  out.push(row("reach-outs (L0, self-reported)", s.reachOuts));
  out.push(row("replies (self-reported)", s.replies));
  out.push(row("bonds", s.bonds));
  out.push(row("max depth", s.maxDepth));
  out.push(row("live chains (claim in last 12 h)", s.liveChains));
  out.push("");
  out.push("cursed over time (p10 / p50 / p90)");
  const max = Math.max(...s.series.map((x) => x.p90), 1);
  for (const x of s.series) {
    out.push(
      `  h ${String(Math.round(x.h)).padStart(3)}  ${String(x.p10).padStart(4)} ${String(x.p50).padStart(4)} ${String(x.p90).padStart(4)}  ${bar(x.p50, max)}`,
    );
  }
  out.push("");
  out.push(
    `typical run #${s.typicalRun.index} (cursed ${s.typicalRun.cursed}, nearest the median) — ${TREE_LEGEND}`,
  );
  const groups = sizes(s.typicalRun.tree);
  for (const root of typicalRoots(s.typicalRun.tree)) {
    const members = groups.get(root) ?? [];
    const depth = Math.max(...members.map((i) => s.typicalRun.tree[i]!.depth));
    out.push("");
    out.push(`chain of ${members.length} (depth ${depth})`);
    out.push(renderTree(s.typicalRun.tree, root));
  }
  out.push("");
  out.push(
    `timing assumptions: pass 1 ${Math.round(TIMING.passAfterH * 60)} min after the claim; claim→lift median ${TIMING.liftMedianH * 60} min, p90 ${TIMING.liftP90H} h; ` +
      `lift→reply median ${TIMING.replyMedianH} h; no rewinds modelled.`,
  );
  out.push(
    `rules: driven through @sd/chain-core (checkClaim, createNode, recordPass, nodeReducer); ` +
      `${s.expiredClaims} claims hit expired links; ${s.ruleRejections} unexpected rule refusals; ${s.cappedRuns} runs capped.`,
  );
  return out.join("\n");
}

export function renderPlan(
  r: PlanResult,
  t: { targetCursed: number; targetReachOuts: number; byHours: number; confidence: number },
  source: string,
): string {
  const out: string[] = [];
  out.push(`Seven Days chain-sim · plan — ${source}`);
  out.push(
    `target: ≥ ${t.targetCursed} cursed and ≥ ${t.targetReachOuts} reach-outs within ${t.byHours} h, with ${pct(t.confidence)} confidence`,
  );
  for (const l of describeParams(r.params, r.effectiveLiftRate, false)) out.push(`  ${l}`);
  for (const w of r.warnings) out.push(`  ! ${w}`);
  out.push("");
  out.push(
    `${"seeds".padStart(6)}${"P(target)".padStart(11)}${"cursed p50".padStart(12)}${"reach-outs p50".padStart(16)}`,
  );
  for (const x of r.rows) {
    const mark = x.seeds === r.seedsNeeded ? "  ← needed" : "";
    out.push(
      `${String(x.seeds).padStart(6)}${pct(x.probability).padStart(11)}${String(x.cursedP50).padStart(12)}${String(x.reachOutsP50).padStart(16)}${mark}`,
    );
  }
  out.push("");
  out.push(
    r.seedsNeeded === null
      ? "No seed count up to the search limit reaches the target with that confidence."
      : `Seeds needed: ${r.seedsNeeded}`,
  );
  return out.join("\n");
}
