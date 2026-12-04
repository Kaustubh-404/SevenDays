// `pnpm sim <run|plan|fit|check>` (§19.4). Runs with tsx from packages/chain-sim. The only file in
// this package that touches the machine (files, network, process).
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import type { PassDist, SimParams } from "./sim";
import { DEFAULT_PARAMS, planSeeds, simulate } from "./sim";
import { renderPlan, renderRun } from "./report";
import { asStats, fitFromStats, paramsFromObserved } from "./fit";
import type { Estimate, FitResult } from "./fit";
import { checkEvents, parseEventLines } from "./check";

const HELP = `Seven Days chain-sim (§19.4). Output is SIMULATED unless a command says it reads observed data.

  pnpm sim run   [--seeds 24] [--open-rate 0.7] [--pass-dist 0.5,0.2,0.2,0.1] [--lift-rate 0.4]
                 [--reply-rate 0.4] [--bond-rate 0.25] [--delay-median 6] [--delay-p90 18]
                 [--horizon-hours 32] [--runs 2000] [--rng-seed 1] [--observed fit.json] [--json]
  pnpm sim plan  [--target-cursed 50] [--target-reach-outs 0] [--by-hours 32] [--confidence 0.8]
                 [--observed fit-or-stats.json] [--seeds-sent N] [rate flags as for run] [--runs 1000]
  pnpm sim fit   --stats-url https://<site>/api/stats | --stats-file stats.json
                 [--seeds-sent N] [--out fit.json] [--json]
  pnpm sim check --events export.jsonl [--json] [--max 20]

Rates: open = P(a sent link is claimed); pass-dist = P(0,1,2,3 passes per claimed node);
lift = P(a claimed node lifts); reply = P(reply | lifted); bond = P(bond | lifted).
Delays are hours from a link being sent to its claim (log-normal median and p90).
check reads JSON lines: {"at":ISO,"type":"claimed","node":"n7","player":"a3","parent":"n2","depth":1}
  (types: claimed, root_started, orphan_restart, demo_joined, ghost_joined, pass_created, warmed,
   summoned, reached_out, ghost_replied, lapsed, rewound, broken; ids are opaque aliases).
`;

type Flags = Map<string, string>;

function parseArgs(argv: readonly string[]): { cmd: string; flags: Flags } {
  const args = argv[0] === "--" ? argv.slice(1) : [...argv];
  const cmd = args[0] !== undefined && !args[0].startsWith("--") ? args.shift()! : "help";
  const flags: Flags = new Map();
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--") continue;
    if (!a.startsWith("--")) throw new Error(`unexpected argument: ${a}`);
    const eq = a.indexOf("=");
    if (eq > 0) flags.set(a.slice(2, eq), a.slice(eq + 1));
    else {
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith("--")) {
        flags.set(a.slice(2), next);
        i++;
      } else flags.set(a.slice(2), "true");
    }
  }
  return { cmd, flags };
}

function num(flags: Flags, name: string): number | undefined {
  const v = flags.get(name);
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`--${name} must be a number (got ${v})`);
  return n;
}

function passDist(flags: Flags): PassDist | undefined {
  const v = flags.get("pass-dist");
  if (v === undefined) return undefined;
  const parts = v.split(",").map((x) => Number(x.trim()));
  if (parts.length !== 4 || parts.some((x) => !Number.isFinite(x))) {
    throw new Error(`--pass-dist needs four numbers p0,p1,p2,p3 (got ${v})`);
  }
  return parts as unknown as PassDist;
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), path), "utf8"));
  } catch (e) {
    throw new Error(`could not read JSON from ${path}: ${(e as Error).message}`);
  }
}

function readText(path: string): string {
  try {
    return readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), path), "utf8");
  } catch (e) {
    throw new Error(`could not read ${path}: ${(e as Error).message}`);
  }
}

/** Simulator parameters from flags, on top of `--observed` (fit or stats), on top of the priors. */
function simParams(
  flags: Flags,
  defaults: Partial<SimParams> = {},
): { params: Partial<SimParams>; source: string } {
  let params: Partial<SimParams> = { ...defaults };
  let source = "priors (§21.1: open 0.7, pass 0.5, 1.8 passes per passer)";
  const observed = flags.get("observed");
  if (observed !== undefined) {
    const seedsSent = num(flags, "seeds-sent");
    const { params: fitted } = paramsFromObserved(
      readJson(observed),
      seedsSent === undefined ? {} : { seedsSent },
    );
    params = { ...params, ...fitted };
    source = `rates fitted from ${observed}`;
  }
  const set = <K extends keyof SimParams>(k: K, v: SimParams[K] | undefined) => {
    if (v !== undefined) params[k] = v;
  };
  set("seeds", num(flags, "seeds"));
  set("openRate", num(flags, "open-rate"));
  set("passDist", passDist(flags));
  set("liftRate", num(flags, "lift-rate"));
  set("replyRate", num(flags, "reply-rate"));
  set("bondRate", num(flags, "bond-rate"));
  set("delayMedianH", num(flags, "delay-median"));
  set("delayP90H", num(flags, "delay-p90"));
  set("horizonH", num(flags, "horizon-hours"));
  set("runs", num(flags, "runs"));
  set("rngSeed", num(flags, "rng-seed"));
  return { params, source };
}

function cmdRun(flags: Flags): void {
  const { params } = simParams(flags);
  const summary = simulate(params);
  if (flags.has("json")) console.log(JSON.stringify(summary, null, 2));
  else console.log(renderRun(summary));
}

function cmdPlan(flags: Flags): void {
  const { params, source } = simParams(flags, { runs: 1000 });
  const targets = {
    targetCursed: num(flags, "target-cursed") ?? 50,
    targetReachOuts: num(flags, "target-reach-outs") ?? 0,
    byHours: num(flags, "by-hours") ?? params.horizonH ?? DEFAULT_PARAMS.horizonH,
    confidence: num(flags, "confidence") ?? 0.8,
  };
  if (targets.confidence <= 0 || targets.confidence >= 1)
    throw new Error("--confidence must be between 0 and 1");
  const maxSeeds = num(flags, "max-seeds");
  const result = planSeeds({ ...targets, params, ...(maxSeeds === undefined ? {} : { maxSeeds }) });
  if (flags.has("json")) console.log(JSON.stringify({ targets, ...result }, null, 2));
  else console.log(renderPlan(result, targets, `SIMULATED from ${source}`));
}

const fmt = (e: Estimate) => `${e.est.toFixed(3)}  (80%: ${e.lo.toFixed(3)}–${e.hi.toFixed(3)})`;

function renderFit(fit: FitResult, from: string): string {
  return [
    `Seven Days chain-sim · fit — OBSERVED counters from ${from}`,
    `  R (mean offspring)   ${fmt(fit.r)}`,
    `  open rate            ${fmt(fit.open)}${fit.open.source === "prior" ? "  [prior, not fitted]" : ""}`,
    `  pass rate (p_pass)   ${fmt(fit.passRate)}`,
    `  lift rate            ${fmt(fit.lift)}`,
    `  reply rate | lifted  ${fmt(fit.reply)}`,
    `  bond rate | lifted   ${fmt(fit.bond)}`,
    `  → sim params: --open-rate ${fit.params.openRate.toFixed(3)} --pass-dist ${fit.params.passDist.map((x) => x.toFixed(3)).join(",")} ` +
      `--lift-rate ${fit.params.liftRate.toFixed(3)} --reply-rate ${fit.params.replyRate.toFixed(3)} --bond-rate ${fit.params.bondRate.toFixed(3)}`,
    ...fit.notes.map((n) => `  note: ${n}`),
  ].join("\n");
}

async function cmdFit(flags: Flags): Promise<void> {
  const url = flags.get("stats-url");
  const file = flags.get("stats-file");
  if (url === undefined && file === undefined)
    throw new Error("fit needs --stats-url <https://site/api/stats> or --stats-file <file>");
  let body: unknown;
  let from: string;
  if (url !== undefined) {
    from = url;
    try {
      const res = await fetch(url, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      body = await res.json();
    } catch (e) {
      const reason =
        e instanceof Error
          ? e.cause instanceof Error
            ? `${e.message} (${e.cause.message})`
            : e.message
          : String(e);
      throw new Error(
        `could not read ${url}: ${reason}\n` +
          `  · check the site is deployed and the URL ends in /api/stats (it is public, no token needed);\n` +
          `  · or save the JSON from a browser and run: pnpm sim fit --stats-file stats.json`,
      );
    }
  } else {
    from = file!;
    body = readJson(file!);
  }
  const seedsSent = num(flags, "seeds-sent");
  const fit = fitFromStats(asStats(body), seedsSent === undefined ? {} : { seedsSent });
  const out = flags.get("out");
  if (out !== undefined)
    writeFileSync(
      resolve(process.env.INIT_CWD ?? process.cwd(), out),
      `${JSON.stringify(fit, null, 2)}\n`,
    );
  if (flags.has("json")) console.log(JSON.stringify(fit, null, 2));
  else
    console.log(
      renderFit(fit, from) + (out === undefined ? "" : `\n  saved: ${out} (use with --observed)`),
    );
}

function cmdCheck(flags: Flags): void {
  const file = flags.get("events");
  if (file === undefined) throw new Error("check needs --events <export.jsonl>");
  const { events, errors } = parseEventLines(readText(file));
  const report = checkEvents(events);
  if (flags.has("json")) {
    console.log(JSON.stringify({ parseErrors: errors, ...report }, null, 2));
  } else {
    const max = num(flags, "max") ?? 20;
    const lines = [
      `Seven Days chain-sim · check — ${file}: ${report.events} events, ${report.nodes} nodes, ${report.skipped} other events skipped`,
    ];
    for (const e of errors) lines.push(`  parse: ${e}`);
    for (const d of report.dataIssues) lines.push(`  data: ${d}`);
    const counts = new Map<string, number>();
    for (const v of report.violations) counts.set(v.property, (counts.get(v.property) ?? 0) + 1);
    lines.push(
      report.violations.length === 0
        ? "  no violations of P-CORE-a…f"
        : `  violations: ${[...counts.entries()].map(([k, n]) => `${k} ×${n}`).join(", ")}`,
    );
    for (const v of report.violations.slice(0, max)) {
      lines.push("", `${v.property} · ${v.node}: ${v.message}`);
      for (const e of v.slice) lines.push(`    ${JSON.stringify(e)}`);
    }
    if (report.violations.length > max)
      lines.push("", `… ${report.violations.length - max} more (use --max or --json)`);
    console.log(lines.join("\n"));
  }
  if (report.violations.length > 0) process.exitCode = 2;
}

async function main(): Promise<void> {
  const { cmd, flags } = parseArgs(process.argv.slice(2));
  switch (cmd) {
    case "run":
      return cmdRun(flags);
    case "plan":
      return cmdPlan(flags);
    case "fit":
      return cmdFit(flags);
    case "check":
      return cmdCheck(flags);
    case "help":
    case "--help":
      console.log(HELP);
      return;
    default:
      throw new Error(`unknown command "${cmd}"\n\n${HELP}`);
  }
}

main().catch((e: unknown) => {
  console.error(`sim: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
});
