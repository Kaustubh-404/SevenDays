#!/usr/bin/env node
// Guards G3/G4: run the fast property tier for the packages a change touches (§19.3).
//
//   node scripts/guards/props-gate.mjs                 # staged files, else diff vs origin/main, else working tree
//   node scripts/guards/props-gate.mjs --base main     # diff against another ref
//   node scripts/guards/props-gate.mjs --all           # every property test (CI G4; FC_TIER=deep for the nightly)
//   node scripts/guards/props-gate.mjs --dry-run       # print what would run
//
// Mapping: packages/<name>/** → that package plus every workspace package that depends on it (a contracts change
// re-checks everything); apps/web/src/** → apps/web/src; root test config or the lockfile → everything.
// Runs `pnpm exec vitest run --project props <paths…>` with FC_TIER=fast unless FC_TIER is set; fast-check prints
// the shrunk counterexample and the seed/path to replay (FC_SEED=… FC_PATH=…, see docs/pbt/README.md).
// Exit 0 = green or nothing to run; otherwise vitest's exit code.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ROOT, args, changedFiles, plural, walk } from "./lib.mjs";

const opts = args();
const label = "[G3 props-gate]";
const PROP = /\.prop\.test\.(ts|tsx)$/;
const ALL_TRIGGERS =
  /^(vitest\.config\.ts|vitest\.fc-setup\.ts|package\.json|pnpm-lock\.yaml|tsconfig\.base\.json)$/;

// Workspace graph from package.json files.
const pkgs = new Map(); // dir → { name, deps:Set }
const pkgRoot = join(ROOT, "packages");
if (existsSync(pkgRoot)) {
  for (const d of readdirSync(pkgRoot, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    const pj = join(pkgRoot, d.name, "package.json");
    if (!existsSync(pj)) continue;
    const j = JSON.parse(readFileSync(pj, "utf8"));
    pkgs.set(`packages/${d.name}`, {
      name: j.name,
      deps: new Set(
        Object.keys({ ...j.dependencies, ...j.devDependencies }).filter((n) =>
          n.startsWith("@sd/"),
        ),
      ),
    });
  }
}
const byName = new Map([...pkgs].map(([dir, p]) => [p.name, dir]));
function withDependents(dirs) {
  const out = new Set(dirs);
  let grew = true;
  while (grew) {
    grew = false;
    for (const [dir, p] of pkgs) {
      if (out.has(dir)) continue;
      if ([...p.deps].some((n) => out.has(byName.get(n)))) {
        out.add(dir);
        grew = true;
      }
    }
  }
  // apps/web depends on every package
  if (dirs.some((d) => d.startsWith("packages/"))) out.add("apps/web/src");
  return [...out];
}

let targets;
let why;
if (opts.all) {
  targets = ["packages", "apps/web/src"];
  why = "--all";
} else {
  const { files, source } = changedFiles({
    base: typeof opts.base === "string" ? opts.base : undefined,
  });
  why = `${plural(files.length, "changed file")} (${source})`;
  if (files.some((f) => ALL_TRIGGERS.test(f))) targets = ["packages", "apps/web/src"];
  else {
    const touched = new Set();
    for (const f of files) {
      const m = /^(packages\/[^/]+)\//.exec(f);
      if (m && pkgs.has(m[1])) touched.add(m[1]);
      else if (f.startsWith("apps/web/src/")) touched.add("apps/web/src");
    }
    targets = touched.size ? withDependents([...touched]) : [];
  }
}

const tier = process.env.FC_TIER ?? "fast";
// Only paths that actually hold property tests (vitest exits non-zero on "no test files" otherwise).
const withProps = targets.filter((t) => walk(join(ROOT, t), (p) => PROP.test(p)).length > 0);
console.log(`${label} ${why}; packages in scope: ${targets.length ? targets.join(", ") : "none"}`);
if (!targets.length) {
  console.log(`${label} nothing to check: the change touches no package with properties.`);
  process.exit(0);
}
if (!withProps.length) {
  console.log(`${label} nothing to check yet: no *.prop.test.ts files in ${targets.join(", ")}.`);
  process.exit(0);
}
const cmd = ["exec", "vitest", "run", "--project", "props", "--passWithNoTests", ...withProps];
console.log(`${label} FC_TIER=${tier} pnpm ${cmd.join(" ")}`);
if (opts["dry-run"]) process.exit(0);
const t0 = Date.now();
const r = spawnSync("pnpm", cmd, {
  cwd: ROOT,
  stdio: "inherit",
  env: { ...process.env, FC_TIER: tier },
});
const secs = ((Date.now() - t0) / 1000).toFixed(1);
if (r.status !== 0) {
  console.log(
    `${label} FAILED after ${secs}s. A property is false: read the shrunk counterexample above, record it in ` +
      `docs/pbt/<date>-<P-ID>.md, add a regression example, then fix the code. Never weaken the property.`,
  );
  process.exit(r.status ?? 1);
}
console.log(`${label} OK in ${secs}s (${plural(withProps.length, "path")}).`);
