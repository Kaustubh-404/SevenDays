#!/usr/bin/env node
// Guard G9: UI bans (docs/design/ui-brief.md §8). Node 24 stdlib only.
//
//   node scripts/guards/ui-bans.mjs                    # ratchet: fail only on hits above the baseline
//   node scripts/guards/ui-bans.mjs --list             # print every hit (baseline ones too)
//   node scripts/guards/ui-bans.mjs --strict           # ignore the baseline: any hit fails (the overhaul's P10 gate)
//   node scripts/guards/ui-bans.mjs --update-baseline  # rewrite scripts/guards/ui-bans-baseline.json from today's hits
//   node scripts/guards/ui-bans.mjs <file> …           # check only these files (repo-relative or absolute)
//   node scripts/guards/ui-bans.mjs --hook             # Kiro PostToolUse: read the event JSON on stdin, check the
//                                                      # written files under apps/web/src (.kiro/hooks/ui-bans-after-write.json)
//
// What it flags (apps/web/src/**/*.{ts,tsx,css}):
//   card       `border-line` / `rounded-card`: the 1 px bordered rounded card (§8.1, §0.3)
//   font       a retired face: Inter, VT323, Special Elite, Caveat, Noto Sans Devanagari (§8.2, §2.2)
//   emoji      an emoji character in a .tsx file, i.e. an emoji used as an icon in JSX (§8.9, §2.3).
//              Plain typographic arrows and shapes (U+2190–21FF, U+25A0–25FF, U+2B00–2BFF) pass unless followed
//              by the emoji variation selector U+FE0F; ✓ · ⟫ are not emoji and always pass.
//   demo       a `DemoBadge` component or a bare "DEMO" badge literal (§8.11). "DEMO GHOST · bot" text is allowed.
//   tiny       text smaller than 12 px: `text-[10px]`, `text-[11px]`, `text-[0.6rem]`, CSS `font-size: 11px` (§2.2)
//
// The baseline is the list of hits that existed when the overhaul started (counts per file and rule). The ratchet
// fails when a file gains a hit; each overhaul phase removes hits and shrinks the baseline with --update-baseline.
// Escapes: `ui-bans-ignore` on the line, or `ui-bans-ignore-next-line` on the line above, with a reason.
// Exit 0 = clean (or only baseline hits); 1 = new hits (or any hit with --strict).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import { ROOT, args, plural, rel, walk } from "./lib.mjs";

const opts = args();
const label = "[G9 ui-bans]";
const SCAN_ROOT = join(ROOT, "apps/web/src");
const BASELINE_PATH = join(ROOT, "scripts/guards/ui-bans-baseline.json");
const EXT = /\.(ts|tsx|css)$/;
const SKIP_FILE = /\.(test|prop\.test|int\.test)\.tsx?$/;

const RETIRED = /\b(?:Inter|VT323|Special ?Elite|Caveat|Noto ?Sans ?Devanagari)\b/g;
const CARD = /(?<![\w-])-{0,2}(?:border-line|rounded-card)(?![\w-])/g;
const DEMO_COMPONENT = /\bDemoBadge\b/;
const DEMO_LITERAL = /(["'`>]\s*)DEMO(\s*["'`<{])/;
const TINY_CLASS = /\btext-\[(\d*\.?\d+)(px|rem|em)\]/g;
const TINY_CSS = /font-size:\s*(\d*\.?\d+)(px|rem|em)\b/g;
const PICTO = /\p{Extended_Pictographic}\uFE0F?/gu;
const TYPOGRAPHIC = (cp) =>
  (cp >= 0x2190 && cp <= 0x21ff) ||
  (cp >= 0x25a0 && cp <= 0x25ff) ||
  (cp >= 0x2b00 && cp <= 0x2bff);

const RULES = {
  card: "1 px bordered rounded card (border-line / rounded-card): use an object or a light pool (§8.1)",
  font: "retired font (Inter, VT323, Special Elite, Caveat, Noto Sans Devanagari): see §2.2 (§8.2)",
  emoji: "emoji used as an icon: use the Phosphor sprite or a real object (§8.9)",
  demo: "per-element DEMO badge: use one SCREENER COPY stamp plus the DEMO GHOST · bot text (§8.11)",
  tiny: "text under 12 px: 12/16 is the floor (§2.2)",
};

const tooSmall = (n, unit) => (unit === "px" ? n < 12 : n < 0.75);

/** A line that is only a comment (// …, /* …, * …). Comments still count for fonts and cards (stale docs). */
const commentOnly = (line) => /^\s*(\/\/|\/\*|\*)/.test(line);

function scanText(text, file) {
  const hits = [];
  const lines = text.split("\n");
  const tsx = file.endsWith(".tsx");
  const css = file.endsWith(".css");
  lines.forEach((line, i) => {
    if (/ui-bans-ignore(?!-next-line)/.test(line)) return;
    if (i > 0 && /ui-bans-ignore-next-line/.test(lines[i - 1])) return;
    const add = (rule, match) =>
      hits.push({ file, line: i + 1, rule, match: match.trim().slice(0, 60) });

    for (const m of line.matchAll(CARD)) add("card", m[0]);
    for (const m of line.matchAll(RETIRED)) add("font", m[0]);

    if (!css) {
      const comp = DEMO_COMPONENT.exec(line);
      if (comp) add("demo", comp[0]);
      else {
        const lit = DEMO_LITERAL.exec(line);
        if (lit && !commentOnly(line)) add("demo", "DEMO");
      }
    }

    for (const m of line.matchAll(TINY_CLASS)) if (tooSmall(Number(m[1]), m[2])) add("tiny", m[0]);
    if (css)
      for (const m of line.matchAll(TINY_CSS)) if (tooSmall(Number(m[1]), m[2])) add("tiny", m[0]);

    if (tsx && !commentOnly(line)) {
      for (const m of line.matchAll(PICTO)) {
        const cp = m[0].codePointAt(0);
        if (TYPOGRAPHIC(cp) && !m[0].endsWith("\uFE0F")) continue;
        add("emoji", `${m[0]} (U+${cp.toString(16).toUpperCase()})`);
      }
    }
  });
  return hits;
}

function scanFiles(files) {
  return files.flatMap((f) => (existsSync(f) ? scanText(readFileSync(f, "utf8"), rel(f)) : []));
}

const count = (hits) => {
  const out = {};
  for (const h of hits) {
    out[h.file] ??= {};
    out[h.file][h.rule] = (out[h.file][h.rule] ?? 0) + 1;
  }
  return out;
};

const readStdin = async () => {
  if (process.stdin.isTTY) return "";
  let data = "";
  for await (const chunk of process.stdin) data += chunk;
  return data;
};

/** Paths a Kiro write tool touched. The input shape varies across Kiro versions, so walk every string value. */
async function hookPaths() {
  let event = {};
  try {
    event = JSON.parse((await readStdin()) || "{}");
  } catch {
    return [];
  }
  const out = new Set();
  const visit = (v) => {
    if (typeof v === "string") {
      const p = (isAbsolute(v) ? relative(ROOT, v) : v).split("\\").join("/");
      if (/^apps\/web\/src\/[^\n]*\.(ts|tsx|css)$/.test(p) && !SKIP_FILE.test(p))
        out.add(join(ROOT, p));
    } else if (v && typeof v === "object") for (const x of Object.values(v)) visit(x);
  };
  visit(event.tool_input ?? event);
  return [...out];
}

// ---- main ----------------------------------------------------------------------------------------------------
const baseline = existsSync(BASELINE_PATH)
  ? (JSON.parse(readFileSync(BASELINE_PATH, "utf8")).files ?? {})
  : {};

let files;
if (opts.hook) {
  files = await hookPaths();
  if (!files.length) process.exit(0);
} else if (opts._.length) {
  files = opts._.map((f) => (isAbsolute(f) ? f : join(ROOT, f))).filter((f) => EXT.test(f));
} else {
  files = walk(SCAN_ROOT, (p) => EXT.test(p) && !SKIP_FILE.test(p));
}

const hits = scanFiles(files);
const counts = count(hits);

if (opts["update-baseline"]) {
  if (opts._.length || opts.hook) {
    console.error(`${label} --update-baseline scans the whole tree; don't pass files.`);
    process.exit(2);
  }
  const sorted = Object.fromEntries(
    Object.keys(counts)
      .sort()
      .map((f) => [f, counts[f]]),
  );
  writeFileSync(
    BASELINE_PATH,
    JSON.stringify(
      {
        $comment:
          "G9 ui-bans ratchet (scripts/guards/ui-bans.mjs). Hits that existed when the UI overhaul started. Shrink it with --update-baseline as phases remove them; the overhaul is done when it is empty and --strict passes. Never grow it by hand.",
        total: hits.length,
        files: sorted,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `${label} baseline written: ${plural(hits.length, "hit")} in ${plural(Object.keys(sorted).length, "file")}.`,
  );
  process.exit(0);
}

// A hit is "new" when its file/rule count exceeds the baseline. With --strict every hit is new.
const fresh = [];
const known = [];
for (const [file, rules] of Object.entries(counts)) {
  for (const [rule, n] of Object.entries(rules)) {
    const allowed = opts.strict ? 0 : (baseline[file]?.[rule] ?? 0);
    const these = hits.filter((h) => h.file === file && h.rule === rule);
    (n > allowed ? fresh : known).push(
      ...these.map((h) => ({ ...h, over: n > allowed, n, allowed })),
    );
  }
}

const fmt = (h) => `  ${h.file}:${h.line}  ${h.rule.padEnd(5)}  ${h.match}`;
const byRule = (list) =>
  Object.keys(RULES)
    .map((r) => [r, list.filter((h) => h.rule === r).length])
    .filter(([, n]) => n);

if (opts.hook) {
  // Hook mode: tell the agent about every hit in the files it just wrote. New ones block (stderr, exit 1).
  if (known.length) {
    console.log(
      `${label} pre-existing §8 bans in the file(s) you just wrote (remove them when you touch that UI):`,
    );
    for (const h of known) console.log(fmt(h));
  }
  if (fresh.length) {
    console.error(`${label} new §8 bans in the file(s) you just wrote. Fix them before moving on:`);
    for (const h of fresh) console.error(`${fmt(h)}\n      → ${RULES[h.rule]}`);
    process.exit(1);
  }
  process.exit(0);
}

console.log(`\n${label} UI bans (docs/design/ui-brief.md §8) in ${plural(files.length, "file")}`);
if (opts.list) for (const h of hits) console.log(fmt(h));
for (const [r, n] of byRule(hits))
  console.log(`  ${r.padEnd(5)} ${String(n).padStart(4)}  ${RULES[r]}`);

const stale = Object.entries(baseline).flatMap(([file, rules]) =>
  Object.entries(rules)
    .filter(([rule, n]) => (counts[file]?.[rule] ?? 0) < n)
    .map(([rule]) => `${file} (${rule})`),
);
if (stale.length && !opts.strict && !opts._.length)
  console.log(
    `  ${plural(stale.length, "baseline entry")} can shrink: run with --update-baseline.`,
  );

if (fresh.length) {
  console.error(
    `${label} FAIL: ${plural(fresh.length, "hit")} ${opts.strict ? "(strict: the baseline is ignored)" : "above the baseline"}:`,
  );
  for (const h of fresh) console.error(fmt(h));
  process.exit(1);
}
console.log(
  hits.length
    ? `${label} ok: ${plural(hits.length, "hit")}, all in the baseline (the overhaul removes them).`
    : `${label} ok: no hits.`,
);
process.exit(0);
