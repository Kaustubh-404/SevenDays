#!/usr/bin/env node
// Kiro PostToolUse hook (.kiro/hooks/guards-after-write.json). Reads the hook event JSON on stdin, finds
// the file paths the write tool touched, and runs only the repository guards that cover those paths.
// Exit 0: clean (or nothing to check). Exit 1: a guard failed; its output goes to stderr, which Kiro hands
// back to the agent so it can fix the problem in the same turn.
import { spawnSync } from "node:child_process";
import { isAbsolute, relative } from "node:path";

const GUARDS = [
  {
    name: "G1 migration PII check",
    match: /^supabase\/migrations\/.*\.sql$|^scripts\/guards\/column-allowlist\.json$/,
    cmd: ["node", "scripts/guards/migration-pii-check.mjs"],
  },
  {
    name: "G1 privacy scan",
    match: /^(packages\/contracts|packages\/privacy|apps\/web\/src)\/.*\.(ts|tsx)$/,
    cmd: ["node", "scripts/guards/privacy-scan.mjs"],
  },
  {
    name: "G2 copy lint",
    match:
      /^packages\/copy\/|^packages\/games\/src\/decks\/|^apps\/web\/src\/features\/[^/]+\/strings\.ts$/,
    cmd: ["node", "scripts/guards/copy-lint.mjs"],
  },
  {
    name: "G7 traceability",
    match: /\.(test|prop\.test|int\.test)\.tsx?$|^e2e\/.*\.spec\.ts$/,
    cmd: ["node", "scripts/guards/trace.mjs", "--check"],
  },
];

const readStdin = async () => {
  if (process.stdin.isTTY) return "";
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  return data;
};

// Collect every string in the tool input that looks like a path inside the repo. The write tool's input
// shape is not fixed across Kiro versions, so walk all values instead of relying on one key name.
const paths = new Set();
const walk = (v) => {
  if (typeof v === "string") {
    const p = (isAbsolute(v) ? relative(process.cwd(), v) : v).split("\\").join("/");
    if (/^[\w.@[\]-]+(\/[\w.@[\]-]+)*\.\w+$/.test(p) && !p.startsWith("..")) paths.add(p);
  } else if (v && typeof v === "object") {
    for (const x of Object.values(v)) walk(x);
  }
};

let event = {};
try {
  event = JSON.parse((await readStdin()) || "{}");
} catch {
  process.exit(0);
}
walk(event.tool_input ?? event);

const due = GUARDS.filter((g) => [...paths].some((p) => g.match.test(p)));
let failed = false;
for (const g of due) {
  const r = spawnSync(g.cmd[0], g.cmd.slice(1), { encoding: "utf8" });
  if (r.status !== 0) {
    failed = true;
    process.stderr.write(`[${g.name}] failed after editing ${[...paths].join(", ")}\n`);
    process.stderr.write(`${r.stdout ?? ""}${r.stderr ?? ""}\n`);
  }
}
process.exit(failed ? 1 : 0);
