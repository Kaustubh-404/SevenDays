#!/usr/bin/env node
// Guard G1 (code half): static privacy-leak scan (§15.4 layers 2–3, §19.3).
//
//   node scripts/guards/privacy-scan.mjs [--ci] [--report <path>] [--root <checkout>]
//
// Checks:
//   A. The chokepoint: nothing in the import closure of apps/web/src/lib/api.ts is under lib/ghosts, and api.ts
//      (or anything it pulls in from apps/web/src) never names the LocalOnly type (escape hatch for a type guard:
//      a `privacy-scan: allow-localonly` comment on that line). lib/ghosts never imports lib/api.
//   B. Network egress: `fetch(`, `navigator.sendBeacon(`, `new XMLHttpRequest`, `new EventSource` in apps/web/src
//      only in lib/api.ts, lib/server/**, app/api/** route handlers, files with `import "server-only"`, and the
//      OG image routes. Test files are skipped.
//   C. IndexedDB only inside lib/ghosts (`indexedDB.` or an `idb` import elsewhere fails).
//   D. Contract fields in packages/contracts/src named like name/phone/contact/ghost/email/address/tel/mobile
//      that are not on scripts/guards/privacy-allowlist.json.
// With --ci (or CI=true) the report is also written to docs/guards/privacy-scan-report.md (a CI artifact).
// Exit 0 = clean or nothing to check yet; 1 = findings.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { ROOT, args, lineOf, plural, rel, walk } from "./lib.mjs";

const opts = args();
const label = "[G1 privacy-scan]";
const ciMode = Boolean(opts.ci) || process.env.CI === "true";
const reportPath = resolve(ROOT, opts.report ?? "docs/guards/privacy-scan-report.md");

// --root points the scan at another checkout (used by the smoke tests in docs/guards/smoke-tests.md).
const BASE = resolve(opts.root ?? ROOT);
const WEB_SRC = join(BASE, "apps/web/src");
const API = join(WEB_SRC, "lib/api.ts");
const GHOSTS = join(WEB_SRC, "lib/ghosts");
const CONTRACTS = join(BASE, "packages/contracts/src");
const allow = JSON.parse(readFileSync(join(ROOT, "scripts/guards/privacy-allowlist.json"), "utf8"));
const FIELD_ALLOW = new Set(Object.keys(allow.contractFields ?? {}));
const FIELD_ALLOW_RE = Object.keys(allow.contractFieldPatterns ?? {}).map((p) => new RegExp(p));

const CODE = /\.(ts|tsx|mts|cts|js|jsx|mjs)$/;
const TEST = /\.(test|spec|prop\.test|int\.test)\.(ts|tsx|js|mjs)$|\/__tests__\//;

/** Blank comments (keep strings), preserving offsets. */
function stripComments(src) {
  const out = src.split("");
  const blank = (a, b) => {
    for (let k = a; k < b; k++) if (out[k] !== "\n") out[k] = " ";
  };
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === "/" && n === "/") {
      const e = src.indexOf("\n", i);
      const stop = e === -1 ? src.length : e;
      blank(i, stop);
      i = stop;
    } else if (c === "/" && n === "*") {
      const e = src.indexOf("*/", i + 2);
      const stop = e === -1 ? src.length : e + 2;
      blank(i, stop);
      i = stop;
    } else if (c === '"' || c === "'" || c === "`") {
      let j = i + 1;
      while (j < src.length && src[j] !== c) {
        if (src[j] === "\\") j++;
        else if (c !== "`" && src[j] === "\n") break;
        j++;
      }
      i = j + 1;
    } else i++;
  }
  return out.join("");
}

const findings = [];
const show = (p) => (p.startsWith(BASE + "/") ? p.slice(BASE.length + 1) : p);
const add = (check, file, line, msg) => findings.push({ check, file: show(file), line, msg });

// ---- import graph helpers ------------------------------------------------------------------------------
const IMPORT_RE =
  /(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["']|require\(\s*["']([^"']+)["']\s*\)/g;

function importsOf(file) {
  const src = stripComments(readFileSync(file, "utf8"));
  const out = [];
  let m;
  IMPORT_RE.lastIndex = 0;
  while ((m = IMPORT_RE.exec(src)))
    out.push({ spec: m[1] ?? m[2] ?? m[3] ?? m[4], line: lineOf(src, m.index) });
  return out;
}

function resolveSpec(from, spec) {
  let base;
  if (spec.startsWith("@/")) base = join(WEB_SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null; // package import: the closure stops at package boundaries
  for (const cand of [
    base,
    ...[".ts", ".tsx", ".mts", ".js", ".mjs"].map((e) => base + e),
    ...["index.ts", "index.tsx", "index.js"].map((f) => join(base, f)),
  ]) {
    try {
      if (statSync(cand).isFile() && CODE.test(cand)) return cand;
    } catch {
      /* not there */
    }
  }
  return base; // unresolved (file not written yet); still useful for path checks
}

const inside = (p, dir) => p === dir || p.startsWith(dir + "/");

// ---- A. chokepoint ---------------------------------------------------------------------------------------
let chokepointChecked = false;
if (existsSync(API)) {
  chokepointChecked = true;
  const seen = new Set([API]);
  const queue = [API];
  while (queue.length) {
    const file = queue.shift();
    for (const { spec, line } of importsOf(file)) {
      const target = resolveSpec(file, spec);
      if (!target) continue;
      if (inside(target, GHOSTS) || /(^|\/)lib\/ghosts(\/|$)/.test(spec)) {
        add(
          "A",
          file,
          line,
          `imports ${spec}: lib/ghosts must never reach lib/api.ts (§15.4 layer 2)`,
        );
        continue;
      }
      if (inside(target, WEB_SRC) && existsSync(target) && !seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
    }
  }
  for (const file of seen) {
    const raw = readFileSync(file, "utf8");
    const src = stripComments(raw);
    const lines = raw.split("\n");
    const re = /\bLocalOnly\b/g;
    let m;
    while ((m = re.exec(src))) {
      const line = lineOf(src, m.index);
      if (/privacy-scan:\s*allow-localonly/.test(lines[line - 1] ?? "")) continue;
      add(
        "A",
        file,
        line,
        `names LocalOnly inside the chokepoint's import closure (${plural(seen.size, "file")})`,
      );
    }
  }
}
if (existsSync(GHOSTS)) {
  for (const file of walk(GHOSTS, (p) => CODE.test(p))) {
    for (const { spec, line } of importsOf(file)) {
      const target = resolveSpec(file, spec);
      if (
        (target && (target === API || target === API.replace(/\.ts$/, ""))) ||
        /(^|\/)lib\/api(\.ts)?$/.test(spec)
      )
        add(
          "A",
          file,
          line,
          `lib/ghosts imports ${spec}: the ghost store must not know the network layer`,
        );
    }
  }
}

// ---- B + C. egress and IndexedDB ----------------------------------------------------------------------------
const EGRESS = [
  { re: /(?<![\w$.])fetch\s*\(/g, what: "fetch(" },
  { re: /\bglobalThis\.fetch\s*\(|\bwindow\.fetch\s*\(/g, what: "fetch(" },
  { re: /navigator\.sendBeacon\s*\(/g, what: "navigator.sendBeacon(" },
  { re: /new\s+XMLHttpRequest\b/g, what: "new XMLHttpRequest" },
  { re: /new\s+EventSource\b/g, what: "new EventSource" },
];
let webFiles = [];
if (existsSync(WEB_SRC)) {
  webFiles = walk(WEB_SRC, (p) => CODE.test(p) && !TEST.test(p));
  for (const file of webFiles) {
    const r = file.slice(WEB_SRC.length + 1);
    const raw = readFileSync(file, "utf8");
    const src = stripComments(raw);
    const serverOnly = /^\s*import\s+["']server-only["']/m.test(src);
    const egressOk =
      r === "lib/api.ts" ||
      r.startsWith("lib/server/") ||
      (r.startsWith("app/api/") && /\/route\.(ts|js)$/.test(r)) ||
      /(^|\/)(opengraph-image|twitter-image)\.(tsx|ts|jsx|js)$/.test(r) ||
      r.startsWith("app/og/") ||
      serverOnly;
    if (!egressOk) {
      for (const { re, what } of EGRESS) {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(src)))
          add(
            "B",
            file,
            lineOf(src, m.index),
            `${what} outside the chokepoint; call lib/api.ts instead (§15.4 layer 3)`,
          );
      }
    }
    if (!inside(file, GHOSTS)) {
      const re = /\bindexedDB\s*\.|from\s+["']idb["']|import\(\s*["']idb["']\s*\)/g;
      let m;
      while ((m = re.exec(src)))
        add(
          "C",
          file,
          lineOf(src, m.index),
          "IndexedDB outside lib/ghosts (the only local store, §15.4 layer 2)",
        );
    }
  }
}

// ---- D. contract fields -------------------------------------------------------------------------------------
const PII_FIELD = /(name|phone|contact|ghost|e_?mail|address|\btel|mobile|whatsapp|msisdn)/i;
let contractFiles = [];
if (existsSync(CONTRACTS)) {
  contractFiles = walk(CONTRACTS, (p) => CODE.test(p) && !TEST.test(p));
  const KEY_RE = /(?:^|[{,(\s])(["']?)([A-Za-z_$][\w$]*)\1\??\s*:(?!:)/gm;
  for (const file of contractFiles) {
    const src = stripComments(readFileSync(file, "utf8"));
    let m;
    KEY_RE.lastIndex = 0;
    while ((m = KEY_RE.exec(src))) {
      const key = m[2];
      if (!PII_FIELD.test(key)) continue;
      // A declaration (`const X: T = …`), not a field.
      if (
        /\b(const|let|var|type|interface|function|enum)\s+$/.test(
          src.slice(Math.max(0, m.index - 20), m.index + 1),
        )
      )
        continue;
      // Only schema-shaped values count as wire fields: z.…, a Schema reference, a TS type, or a nested shape.
      // Literal values (`ghost: "g"` in an enum-code map, labels) are data, not fields.
      const value = src.slice(m.index + m[0].length).trimStart();
      if (
        !/^(z\.|[A-Z]|string\b|number\b|boolean\b|bigint\b|readonly\b|Array<|\{|[a-z]\w*\()/.test(
          value,
        )
      )
        continue;
      if (FIELD_ALLOW.has(key) || FIELD_ALLOW_RE.some((re) => re.test(key))) continue;
      add(
        "D",
        file,
        lineOf(src, m.index + m[0].indexOf(key)),
        `contract field "${key}" looks like personal data; not on scripts/guards/privacy-allowlist.json`,
      );
    }
  }
}

// ---- report ---------------------------------------------------------------------------------------------------
const nothing = !existsSync(WEB_SRC) && !existsSync(CONTRACTS);
const summary = [
  `A chokepoint: ${chokepointChecked ? "apps/web/src/lib/api.ts checked" : "nothing to check yet (apps/web/src/lib/api.ts not written)"}`,
  `B/C egress + IndexedDB: ${webFiles.length ? plural(webFiles.length, "file") + " in apps/web/src" : "nothing to check yet (no apps/web/src code)"}`,
  `D contract fields: ${contractFiles.length ? plural(contractFiles.length, "file") + " in packages/contracts/src" : "nothing to check yet"}`,
];
console.log(label);
for (const s of summary) console.log(`  ${s}`);

if (ciMode) {
  const md = [
    "# Privacy scan report (guard G1)",
    "",
    `Generated by \`node scripts/guards/privacy-scan.mjs --ci\` at ${new Date().toISOString()}.`,
    "",
    ...summary.map((s) => `- ${s}`),
    "",
    findings.length ? `## ${plural(findings.length, "finding")}` : "## No findings",
    "",
    ...(findings.length
      ? [
          "| Check | File | Line | Finding |",
          "|---|---|---|---|",
          ...findings.map((f) => `| ${f.check} | \`${f.file}\` | ${f.line} | ${f.msg} |`),
        ]
      : ["Nothing in the scanned code can carry a ghost's name or number to the network."]),
    "",
  ].join("\n");
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, md);
  console.log(`  report written to ${rel(reportPath)}`);
}

if (findings.length) {
  console.log(`${label} FAILED: ${plural(findings.length, "finding")}`);
  for (const f of findings) console.log(`  FAIL  [${f.check}] ${f.file}:${f.line}  ${f.msg}`);
  process.exit(1);
}
console.log(`${label} ${nothing ? "nothing to check yet." : "OK: no privacy leaks found."}`);
