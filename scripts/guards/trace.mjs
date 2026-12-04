#!/usr/bin/env node
// Guard G7: traceability (§19.3, §19.6). Requirement → property → test file → last result.
//
//   node scripts/guards/trace.mjs              # regenerate docs/TRACE.md            (pnpm trace)
//   node scripts/guards/trace.mjs --check      # fail on unknown IDs, warn on P0 FRs with no test (pnpm trace:check)
//   SPEC_PATH=../Seven_Days_Spec.md node scripts/guards/trace.mjs --extract
//                                              # re-extract docs/requirements.json from the spec (§5, §18.2, §18.3)
//
// Test files (*.test.ts, *.prop.test.ts, *.int.test.ts, e2e/**/*.spec.ts) declare what they validate in a header
// comment within their first 30 lines, e.g.:
//   // Validates: FR-CURSE-002, FR-CURSE-008 | Property: P-CORE-a
//   // Validates: E2E-04, FR-PRIV-001
// Ranges are allowed: P-CORE-a…j, FR-A11Y-001…005, E2E-01…07 ("..." works too).
// Last results come from test-results/vitest.json (`vitest run --reporter=json --outputFile=test-results/vitest.json`)
// and test-results/playwright.json when present.
// Exit 0 = ok (or nothing to check yet); 1 = unknown IDs (--check); 2 = missing spec or requirements.json.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { ROOT, args, plural, rel, walk } from "./lib.mjs";

const opts = args();
const label = "[G7 trace]";
const REQ_PATH = join(ROOT, "docs/requirements.json");
const TRACE_PATH = join(ROOT, "docs/TRACE.md");

// ---- ID parsing --------------------------------------------------------------------------------------------
const RANGE = "\\s*(?:…|\\.\\.\\.?)\\s*";
const FR_RANGE = new RegExp(
  `(FR-(?:[A-Z0-9]+-)+)(\\d{3})${RANGE}(?:FR-(?:[A-Z0-9]+-)+)?(\\d{3})`,
  "g",
);
const P_RANGE = new RegExp(
  `(P-[A-Z]+(?:-[a-z]+)?-)([a-z])${RANGE}(?:P-[A-Z]+(?:-[a-z]+)?-)?([a-z])(?![A-Za-z0-9])`,
  "g",
);
const E2E_RANGE = new RegExp(`E2E-(\\d{2})${RANGE}(?:E2E-)?(\\d{2})`, "g");
const FR_ONE = /FR-(?:[A-Z0-9]+-)+\d{3}(?!\d)/g;
const P_ONE = /P-[A-Z]+(?:-[a-z]+)?-[a-z](?![A-Za-z0-9])/g;
const E2E_ONE = /E2E-\d{2}(?!\d)/g;

function idsIn(text) {
  const out = new Set();
  let t = text;
  t = t.replace(FR_RANGE, (_, pre, a, b) => {
    for (let n = Number(a); n <= Number(b); n++) out.add(`${pre}${String(n).padStart(3, "0")}`);
    return " ";
  });
  t = t.replace(P_RANGE, (_, pre, a, b) => {
    for (let c = a.charCodeAt(0); c <= b.charCodeAt(0); c++) out.add(pre + String.fromCharCode(c));
    return " ";
  });
  t = t.replace(E2E_RANGE, (_, a, b) => {
    for (let n = Number(a); n <= Number(b); n++) out.add(`E2E-${String(n).padStart(2, "0")}`);
    return " ";
  });
  for (const re of [FR_ONE, P_ONE, E2E_ONE]) for (const m of t.matchAll(re)) out.add(m[0]);
  return [...out];
}

// ---- --extract -----------------------------------------------------------------------------------------------
function cells(row) {
  return row
    .replace(/^\s*\|/, "")
    .replace(/\|\s*$/, "")
    .split(/(?<!\\)\|/)
    .map((c) => c.trim());
}
function sectionLines(lines, startRe, endRe) {
  const s = lines.findIndex((l) => startRe.test(l));
  if (s === -1) return [];
  const e = lines.findIndex((l, k) => k > s && endRe.test(l));
  return lines.slice(s, e === -1 ? lines.length : e);
}
const plain = (s) => s.replace(/<br>/g, " ").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();

function extract() {
  const specPath = resolve(ROOT, process.env.SPEC_PATH ?? "../Seven_Days_Spec.md");
  if (!existsSync(specPath)) {
    console.error(
      `${label} spec not found at ${specPath}. Set SPEC_PATH=<path to the spec markdown>.`,
    );
    process.exit(2);
  }
  const raw = readFileSync(specPath, "utf8");
  const lines = raw.split("\n");
  const version = /Document version \|\s*([^|]+)\|/.exec(raw)?.[1].trim() ?? "unknown";

  const requirements = [];
  let area = "";
  for (const l of sectionLines(lines, /^## 5\. /, /^## 6\. /)) {
    const h = /^### (5\.\d+) (.+)$/.exec(l);
    if (h) area = `${h[1]} ${h[2]}`;
    if (!/^\|\s*FR-/.test(l)) continue;
    const [id, text, level, relTag] = cells(l);
    requirements.push({
      id,
      area,
      level: { M: "MUST", S: "SHOULD", Y: "MAY" }[level] ?? level,
      rel: relTag,
      relTag: /^(P0|P1|P2|S|V1|V2)/.exec(relTag)?.[1] ?? relTag,
      text: plain(text),
    });
  }

  const s182 = sectionLines(lines, /^### 18\.2 /, /^### 18\.3 /);
  const priority = new Map();
  for (const l of s182) {
    const m = /^\|\s*\*\*(P0|P1|P2|S)\*\*\s*\|(.+)\|\s*$/.exec(l);
    if (m) for (const id of idsIn(m[2])) priority.set(id, m[1]);
  }
  const properties = [];
  for (const l of s182) {
    if (!/^\|\s*P-/.test(l)) continue;
    const [idCell, statement, generator, pkg, validates] = cells(l);
    const id = idCell.replace(/\s*\(S\)\s*$/, "");
    properties.push({
      id,
      priority: priority.get(id) ?? (/\(S\)/.test(idCell) ? "S" : null),
      statement: plain(statement),
      generator: plain(generator),
      package: plain(pkg),
      validates: idsIn(validates),
    });
  }

  const e2e = [];
  for (const l of sectionLines(lines, /^### 18\.3 /, /^### 18\.4 /)) {
    if (!/^\|\s*E2E-\d/.test(l)) continue;
    const [id, scenario, viewport, validates, prio] = cells(l);
    e2e.push({
      id,
      priority: prio,
      title: plain(scenario.split(/<br>|:\*\*|:/)[0]).replace(/[.:]$/, ""),
      scenario: plain(scenario),
      viewport,
      validates: idsIn(validates),
    });
  }

  const out = {
    $comment:
      "Generated by `SPEC_PATH=<spec> node scripts/guards/trace.mjs --extract` from the product spec (§5, §18.2, §18.3). " +
      "Do not edit by hand; re-extract when the spec changes. Guard G7 reads this file so CI does not need the spec.",
    source: {
      file: specPath.split("/").pop(),
      version,
      sha256: createHash("sha256").update(raw).digest("hex"),
    },
    counts: { requirements: requirements.length, properties: properties.length, e2e: e2e.length },
    requirements,
    properties,
    e2e,
  };
  writeFileSync(REQ_PATH, JSON.stringify(out, null, 2) + "\n");
  console.log(
    `${label} extracted ${plural(requirements.length, "requirement")}, ${plural(properties.length, "property")}, ` +
      `${plural(e2e.length, "E2E scenario")} from ${specPath} (v${version}) → ${rel(REQ_PATH)}`,
  );
}

if (opts.extract) {
  extract();
  process.exit(0);
}

// ---- load requirements -----------------------------------------------------------------------------------------
if (!existsSync(REQ_PATH)) {
  console.error(
    `${label} ${rel(REQ_PATH)} is missing. Run: SPEC_PATH=<spec> node scripts/guards/trace.mjs --extract`,
  );
  process.exit(2);
}
const req = JSON.parse(readFileSync(REQ_PATH, "utf8"));
const FR = new Map(req.requirements.map((r) => [r.id, r]));
const PROPS = new Map(req.properties.map((p) => [p.id, p]));
const E2E = new Map(req.e2e.map((e) => [e.id, e]));
const known = (id) => FR.has(id) || PROPS.has(id) || E2E.has(id);

// ---- scan tests ---------------------------------------------------------------------------------------------------
const TEST_RE = /\.(test|prop\.test|int\.test)\.(ts|tsx|mts|js|mjs)$|(^|\/)e2e\/.*\.spec\.(ts|js)$/;
const testFiles = walk(ROOT, (p) => TEST_RE.test(rel(p)))
  .map(rel)
  .sort();
const tests = []; // { file, ids, unknown, header }
for (const file of testFiles) {
  const head = readFileSync(join(ROOT, file), "utf8").split("\n").slice(0, 30);
  const headerLines = head.filter(
    (l) => /^\s*(\/\/|\*|\/\*)/.test(l) && /(Validates|Property|Properties|E2E)\s*:/.test(l),
  );
  const ids = idsIn(headerLines.join(" "));
  tests.push({
    file,
    header: headerLines.length > 0,
    ids,
    unknown: ids.filter((id) => !known(id)),
  });
}

// ---- last results ---------------------------------------------------------------------------------------------------
const results = new Map(); // file → "pass" | "fail" | "skip"
function loadVitest(p) {
  if (!existsSync(p)) return false;
  try {
    const j = JSON.parse(readFileSync(p, "utf8"));
    for (const t of j.testResults ?? []) {
      const f = rel(resolve(ROOT, t.name));
      const failed =
        t.status === "failed" || (t.assertionResults ?? []).some((a) => a.status === "failed");
      const passed =
        t.status === "passed" || (t.assertionResults ?? []).some((a) => a.status === "passed");
      results.set(f, failed ? "fail" : passed ? "pass" : "skip");
    }
    return true;
  } catch {
    return false;
  }
}
function loadPlaywright(p) {
  if (!existsSync(p)) return false;
  try {
    const j = JSON.parse(readFileSync(p, "utf8"));
    const visit = (suite, file) => {
      const f = suite.file ? `e2e/${suite.file}`.replace(/^e2e\/e2e\//, "e2e/") : file;
      for (const spec of suite.specs ?? []) {
        const prev = results.get(f);
        const now = spec.ok ? "pass" : "fail";
        results.set(f, prev === "fail" ? "fail" : now);
      }
      for (const s of suite.suites ?? []) visit(s, f);
    };
    for (const s of j.suites ?? []) visit(s, null);
    return true;
  } catch {
    return false;
  }
}
const haveVitest = loadVitest(join(ROOT, "test-results/vitest.json"));
const havePw = loadPlaywright(join(ROOT, "test-results/playwright.json"));

// ---- join -----------------------------------------------------------------------------------------------------------
const testsFor = (id) => tests.filter((t) => t.ids.includes(id)).map((t) => t.file);
function frTests(fr) {
  const files = new Set(testsFor(fr));
  for (const p of req.properties)
    if (p.validates.includes(fr)) for (const f of testsFor(p.id)) files.add(f);
  for (const e of req.e2e)
    if (e.validates.includes(fr)) for (const f of testsFor(e.id)) files.add(f);
  return [...files].sort();
}
function verdict(files) {
  if (!files.length) return "no test";
  const rs = files.map((f) => results.get(f));
  if (rs.includes("fail")) return "**fail**";
  if (rs.every((r) => r === "pass")) return "pass";
  if (rs.some((r) => r === "pass")) return "partial";
  return "not run";
}
const link = (f) => `[${f.split("/").pop()}](../${f})`;

const withHeader = tests.filter((t) => t.header);
const unknown = tests.flatMap((t) => t.unknown.map((id) => ({ file: t.file, id })));
const noHeader = tests.filter((t) => !t.header).map((t) => t.file);
const p0 = req.requirements.filter((r) => r.relTag === "P0");
const p0Untested = p0.filter((r) => !frTests(r.id).length);

// ---- --check --------------------------------------------------------------------------------------------------------
if (opts.check) {
  console.log(
    `${label} ${plural(testFiles.length, "test file")} found, ${withHeader.length} with a Validates header`,
  );
  if (!testFiles.length) {
    console.log(
      `${label} nothing to check yet: no test files. (${p0.length} P0 requirements are waiting for tests.)`,
    );
    process.exit(0);
  }
  for (const f of noHeader)
    console.log(`  warn  ${f}: no "// Validates:" header in the first 30 lines`);
  if (p0Untested.length)
    console.log(
      `  warn  ${plural(p0Untested.length, "P0 requirement")} with no test yet: ` +
        p0Untested
          .map((r) => r.id)
          .slice(0, 40)
          .join(", ") +
        (p0Untested.length > 40 ? ", …" : ""),
    );
  if (unknown.length) {
    console.log(`${label} FAILED: ${plural(unknown.length, "unknown ID")} cited by tests`);
    for (const u of unknown)
      console.log(`  FAIL  ${u.file}: ${u.id} is not in docs/requirements.json`);
    process.exit(1);
  }
  console.log(`${label} OK: every cited ID exists.`);
  process.exit(0);
}

// ---- regenerate docs/TRACE.md ----------------------------------------------------------------------------------------
const covered = req.requirements.filter((r) => frTests(r.id).length).length;
const md = [];
md.push(
  "# Traceability: requirement → property → test → last result",
  "",
  "> Generated by `pnpm trace` (`node scripts/guards/trace.mjs`, guard G7). Do not edit by hand.",
  `> Requirements: \`docs/requirements.json\` (spec v${req.source.version}). Generated ${new Date().toISOString()}.`,
  `> Last results: ${haveVitest ? "`test-results/vitest.json`" : "no `test-results/vitest.json` yet"}${havePw ? ", `test-results/playwright.json`" : ""}.`,
  "",
  "## Summary",
  "",
  "| Measure | Value |",
  "|---|---|",
  `| Requirements | ${req.requirements.length} (P0: ${p0.length}) |`,
  `| Requirements with at least one test | ${covered} |`,
  `| P0 requirements with no test | ${p0Untested.length} |`,
  `| Properties named in the catalogue | ${req.properties.length} |`,
  `| E2E scenarios | ${req.e2e.length} |`,
  `| Test files | ${testFiles.length} (${withHeader.length} with a \`Validates:\` header) |`,
  `| Unknown IDs cited by tests | ${unknown.length} |`,
  "",
);
if (!testFiles.length)
  md.push(
    "No test files exist yet. Rows fill in as `*.test.ts`, `*.prop.test.ts`, `*.int.test.ts` and `e2e/*.spec.ts` land.",
    "",
  );
if (unknown.length) {
  md.push(
    "## Unknown IDs (fix these: `pnpm trace:check` fails)",
    "",
    "| Test file | ID |",
    "|---|---|",
  );
  for (const u of unknown) md.push(`| ${link(u.file)} | \`${u.id}\` |`);
  md.push("");
}
md.push("## Requirements");
let currentArea = null;
for (const r of req.requirements) {
  if (r.area !== currentArea) {
    currentArea = r.area;
    md.push(
      "",
      `### ${r.area}`,
      "",
      "| Requirement | Rel. | Properties | Tests | Last result |",
      "|---|---|---|---|---|",
    );
  }
  const props = req.properties.filter((p) => p.validates.includes(r.id)).map((p) => p.id);
  const files = frTests(r.id);
  md.push(
    `| ${r.id} | ${r.rel} | ${props.join(", ") || "—"} | ${files.map(link).join("<br>") || "—"} | ${verdict(files)} |`,
  );
}
md.push(
  "",
  "## Properties (§18.2)",
  "",
  "| Property | Priority | Package | Validates | Tests | Last result |",
  "|---|---|---|---|---|---|",
);
for (const p of req.properties) {
  const files = testsFor(p.id);
  md.push(
    `| ${p.id} | ${p.priority ?? "—"} | ${p.package} | ${p.validates.join(", ") || "—"} | ${files.map(link).join("<br>") || "—"} | ${verdict(files)} |`,
  );
}
md.push(
  "",
  "## E2E scenarios (§18.3)",
  "",
  "| Scenario | Priority | Title | Validates | Tests | Last result |",
  "|---|---|---|---|---|---|",
);
for (const e of req.e2e) {
  const files = testsFor(e.id);
  md.push(
    `| ${e.id} | ${e.priority} | ${e.title.replace(/\|/g, "\\|")} | ${e.validates.join(", ") || "—"} | ${files.map(link).join("<br>") || "—"} | ${verdict(files)} |`,
  );
}
if (noHeader.length) {
  md.push("", "## Test files without a `Validates:` header", "");
  for (const f of noHeader) md.push(`- ${link(f)}`);
}
md.push("");
mkdirSync(dirname(TRACE_PATH), { recursive: true });
writeFileSync(TRACE_PATH, md.join("\n"));
console.log(
  `${label} wrote ${rel(TRACE_PATH)}: ${req.requirements.length} requirements (${covered} with tests), ` +
    `${plural(testFiles.length, "test file")}, ${plural(unknown.length, "unknown ID")}.`,
);
