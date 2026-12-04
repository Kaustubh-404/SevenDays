#!/usr/bin/env node
// Run every repository guard (§19.3) and print one summary. `pnpm guards`.
//
//   node scripts/guards/run-all.mjs            # G1, G2, G3 (changed packages), G6 (skips without a server), G7, G8, G9
//   node scripts/guards/run-all.mjs --staged   # the pre-commit set on staged files: G1, G2, G3, G8, G9
//   node scripts/guards/run-all.mjs --ci       # CI: privacy report artifact, all properties, no OG (own CI step)
//
// Exit 0 when every guard passed (or had nothing to check yet); 1 when any guard failed.
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { ROOT, args } from "./lib.mjs";

const opts = args();
const g = (file, ...a) => ["node", [join("scripts/guards", file), ...a]];
const plan = opts.staged
  ? [
      ["G1 schema", ...g("migration-pii-check.mjs")],
      ["G1 code", ...g("privacy-scan.mjs")],
      ["G2 copy", ...g("copy-lint.mjs")],
      ["G3 props", ...g("props-gate.mjs")],
      ["G8 secrets", ...g("secrets-scan.mjs", "--staged")],
      ["G9 UI bans", ...g("ui-bans.mjs")],
    ]
  : [
      ["G1 schema", ...g("migration-pii-check.mjs")],
      ["G1 code", ...g("privacy-scan.mjs", ...(opts.ci ? ["--ci"] : []))],
      ["G2 copy", ...g("copy-lint.mjs")],
      ["G3/G4 props", ...g("props-gate.mjs", ...(opts.ci ? ["--all"] : []))],
      ...(opts.ci ? [] : [["G6 OG", ...g("og-snapshots.mjs")]]),
      ["G7 trace", ...g("trace.mjs", "--check")],
      ["G8 secrets", ...g("secrets-scan.mjs")],
      ["G9 UI bans", ...g("ui-bans.mjs")],
    ];

const rows = [];
for (const [name, cmd, argv] of plan) {
  const t0 = Date.now();
  const r = spawnSync(cmd, argv, { cwd: ROOT, stdio: "inherit" });
  rows.push({ name, code: r.status ?? 1, ms: Date.now() - t0 });
}
console.log("\nGuard summary");
for (const r of rows)
  console.log(
    `  ${r.code === 0 ? "pass" : "FAIL"}  ${r.name.padEnd(12)} ${(r.ms / 1000).toFixed(1).padStart(5)}s  exit ${r.code}`,
  );
const failed = rows.filter((r) => r.code !== 0);
process.exit(failed.length ? 1 : 0);
