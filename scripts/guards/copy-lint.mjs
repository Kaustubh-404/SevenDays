#!/usr/bin/env node
// Guard G2: copy lint (§17.11, §17.12, §19.3).
//
//   node scripts/guards/copy-lint.mjs [--root <checkout>] [--verbose]
//
// 1. Banned words and phrases: loaded from packages/copy/src/banned.ts (every exported string array is a banned
//    list, except arrays whose name contains "allow", which list game-deck flavour words). If banned.ts is not
//    written yet, the §17.11 list built into this script is used and a notice is printed.
//    Scanned: packages/copy/src/strings.*.ts (and en/hinglish/hi .ts/.json), packages/copy/src/templates.ts,
//    packages/copy/src/prompts/**/*.md, packages/games/src/decks/*.json, packages/games/**/deck*.ts, **/locales/*.json.
//    Game decks may use horror flavour (grave, coffin, rise/rises, tomb, crypt) but never "grave of {person}".
// 2. Key parity across en, hinglish and hi string files (a missing key fails; a missing hi file only warns).
// 3. Length limits: wa.me texts (keys like CP-WA-*, wa.*, whatsapp*) ≤ 2,000 characters; OSD lines (keys
//    containing "osd", or a `@osd` comment on/above the line) ≤ 32 characters per line.
// Escapes: `copy-lint-ignore` on the line (or `copy-lint-ignore-next-line` above it); in Markdown,
// `<!-- copy-lint:off -->` … `<!-- copy-lint:on -->` (for prompts that must quote the banned list to the model).
// Exit 0 = clean or nothing to check yet; 1 = violations.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROOT, args, lineOf, plural, walk } from "./lib.mjs";

const opts = args();
const BASE = resolve(opts.root ?? ROOT);
const label = "[G2 copy-lint]";
const show = (p) => (p.startsWith(BASE + "/") ? p.slice(BASE.length + 1) : p);
const COPY = join(BASE, "packages/copy/src");
const GAMES = join(BASE, "packages/games/src");

// §17.11 fallback, used only until packages/copy/src/banned.ts exists.
const FALLBACK_BANNED = [
  "dead",
  "died",
  "death",
  "RIP",
  "funeral",
  "grave of {person}",
  "dead friend",
  "you will die",
  "bad luck",
  "something terrible",
  "or else",
  "before it's too late",
  "you owe",
  "forward to 10",
  "share with all your groups",
  "send to everyone",
  "karma",
  "jinx",
  "evil eye",
  "nazar",
  "shraap",
  "श्राप",
  "kala jadu",
  "tona-totka",
  "tona totka",
  "black magic",
  "tantric",
  "काला जादू",
  "टोना-टोटका",
  "Samara",
  "Sadako",
  "the well",
  "long-haired girl",
  "Ringu",
  "why did you stop talking to me",
  "I know you've been avoiding me",
  "please reply",
  "abandoned",
  "ignored",
  "neglected",
  "failed",
  "maut",
  "mar gaya",
  "मौत",
  "मर गया",
];
const DECK_FLAVOUR = [
  "grave",
  "graves",
  "coffin",
  "coffins",
  "rise",
  "rises",
  "risen",
  "rising",
  "tomb",
  "crypt",
];

const findings = [];
const warnings = [];
const notices = [];
const fail = (file, line, msg) => findings.push(`${show(file)}:${line}  ${msg}`);

// ---- tiny JS/TS literal scanner --------------------------------------------------------------------------
function skipString(src, i) {
  const q = src[i];
  let j = i + 1;
  while (j < src.length && src[j] !== q) {
    if (src[j] === "\\") j++;
    j++;
  }
  return j + 1;
}
function skipTemplate(src, i) {
  let j = i + 1;
  while (j < src.length && src[j] !== "`") {
    if (src[j] === "\\") j += 2;
    else if (src[j] === "$" && src[j + 1] === "{") j = skipBalanced(src, j + 1);
    else j++;
  }
  return j + 1;
}
function skipComment(src, i) {
  if (src[i + 1] === "/") {
    const e = src.indexOf("\n", i);
    return e === -1 ? src.length : e;
  }
  const e = src.indexOf("*/", i + 2);
  return e === -1 ? src.length : e + 2;
}
function skipBalanced(src, i) {
  const open = src[i];
  const close = { "{": "}", "(": ")", "[": "]" }[open];
  let depth = 0;
  let j = i;
  while (j < src.length) {
    const c = src[j];
    if (c === '"' || c === "'") j = skipString(src, j);
    else if (c === "`") j = skipTemplate(src, j);
    else if (c === "/" && (src[j + 1] === "/" || src[j + 1] === "*")) j = skipComment(src, j);
    else {
      if (c === open) depth++;
      else if (c === close && --depth === 0) return j + 1;
      j++;
    }
  }
  return j;
}
const unescape = (s) =>
  s.replace(/\\u\{([0-9a-fA-F]+)\}|\\u([0-9a-fA-F]{4})|\\(.)/g, (_, a, b, c) =>
    a || b ? String.fromCodePoint(parseInt(a || b, 16)) : c === "n" ? "\n" : c === "t" ? "\t" : c,
  );
/** Text of a string/template literal starting at i; `${…}` becomes `{x}`. */
function literalAt(src, i) {
  const q = src[i];
  if (q !== "`") {
    const end = skipString(src, i);
    return { text: unescape(src.slice(i + 1, end - 1)), end };
  }
  let out = "";
  let j = i + 1;
  while (j < src.length && src[j] !== "`") {
    if (src[j] === "\\") {
      out += src.slice(j, j + 2);
      j += 2;
    } else if (src[j] === "$" && src[j + 1] === "{") {
      const e = skipBalanced(src, j + 1);
      out += "{x}";
      j = e;
    } else out += src[j++];
  }
  return { text: unescape(out), end: j + 1 };
}
/** Every string literal in a TS/JS file, with its line and offset (comments and imports skipped; object keys too
 *  with `skipKeys`). */
function allLiterals(src, { skipKeys = false } = {}) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === "/" && (src[i + 1] === "/" || src[i + 1] === "*")) i = skipComment(src, i);
    else if (c === '"' || c === "'" || c === "`") {
      const { text, end } = literalAt(src, i);
      const before = src.slice(Math.max(0, i - 40), i);
      const isKey =
        skipKeys && /^\s*:(?!:)/.test(src.slice(end, end + 20)) && !/\?\s*$/.test(before);
      if (!/\b(from|import)\s*\(?\s*$/.test(before) && !isKey)
        out.push({ text, line: lineOf(src, i), index: i });
      i = end;
    } else i++;
  }
  return out;
}

/** Flattened `key → {value, line}` of the first exported object literal (nested keys joined with "."). */
function parseLocaleTs(src) {
  const start = /export\s+(?:default\s+|const\s+[\w$]+\s*(?::[^=]+)?=\s*)(?:\w+\s*\(\s*)?\{/.exec(
    src,
  );
  if (!start) return null;
  const map = new Map();
  const ws = (i) => {
    while (i < src.length) {
      if (/\s/.test(src[i])) i++;
      else if (src[i] === "/" && (src[i + 1] === "/" || src[i + 1] === "*"))
        i = skipComment(src, i);
      else break;
    }
    return i;
  };
  const skipExpr = (i) => {
    while (i < src.length && src[i] !== "," && src[i] !== "}") {
      const c = src[i];
      if (c === '"' || c === "'") i = skipString(src, i);
      else if (c === "`") i = skipTemplate(src, i);
      else if (c === "(" || c === "[" || c === "{") i = skipBalanced(src, i);
      else if (c === "/" && (src[i + 1] === "/" || src[i + 1] === "*")) i = skipComment(src, i);
      else i++;
    }
    return i;
  };
  const obj = (i, prefix) => {
    i = ws(i + 1);
    while (i < src.length && src[i] !== "}") {
      if (src.startsWith("...", i)) {
        i = ws(skipExpr(i));
        if (src[i] === ",") i = ws(i + 1);
        continue;
      }
      let key;
      if (src[i] === '"' || src[i] === "'") {
        const l = literalAt(src, i);
        key = l.text;
        i = l.end;
      } else if (src[i] === "[") {
        i = skipBalanced(src, i);
        key = null;
      } else {
        const m = /^[\w$]+/.exec(src.slice(i, i + 200));
        if (!m) return skipBalanced(src, i);
        key = m[0];
        i += m[0].length;
      }
      const keyLine = lineOf(src, i);
      i = ws(i);
      if (src[i] === "(") {
        i = ws(skipBalanced(src, i));
        if (src[i] === ":") i = ws(skipExpr(ws(i + 1)));
        if (src[i] === "{") i = skipBalanced(src, i);
        if (key) map.set(prefix + key, { value: null, line: keyLine });
      } else if (src[i] === ":") {
        i = ws(i + 1);
        if (src[i] === "{") {
          i = obj(i, prefix + key + ".");
        } else if (src[i] === '"' || src[i] === "'" || src[i] === "`") {
          const vline = lineOf(src, i);
          const l = literalAt(src, i);
          i = ws(l.end);
          if (/^(as\s+const|satisfies)/.test(src.slice(i, i + 12)) || src[i] === "+")
            i = skipExpr(i);
          if (key) map.set(prefix + key, { value: l.text, line: keyLine, vline });
        } else {
          i = skipExpr(i);
          if (key) map.set(prefix + key, { value: null, line: keyLine });
        }
      } else if (key) map.set(prefix + key, { value: null, line: keyLine }); // shorthand
      i = ws(i);
      if (src[i] === ",") i = ws(i + 1);
    }
    return i + 1;
  };
  obj(start.index + start[0].length - 1, "");
  return map;
}
function flattenJson(v, prefix = "", out = new Map()) {
  if (typeof v === "string") out.set(prefix.replace(/\.$/, ""), { value: v, line: 0 });
  else if (Array.isArray(v)) v.forEach((x, k) => flattenJson(x, `${prefix}${k}.`, out));
  else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) flattenJson(x, `${prefix}${k}.`, out);
  return out;
}

// ---- banned lists ----------------------------------------------------------------------------------------
// banned.ts is read without running TypeScript: for every `export const NAME … = <initializer>`, the string
// literals inside the initializer (not object keys) are collected. NAME containing "ALLOW": an object
// `{ "CP-ID": ["term"] }` allows those terms in that one copy string; an array lists game-deck flavour words.
// NAME containing "OPENER": opener-only bans, applied to the template openers in templates.ts (with the copy list).
// Anything else: the copy list (§17.11), applied everywhere.
let copyTerms = FALLBACK_BANNED;
const openerTerms = [];
const allowByKey = new Map(); // copy id → Set(terms)
const flavourList = [...DECK_FLAVOUR];
const bannedFile = join(COPY, "banned.ts");
if (existsSync(bannedFile)) {
  const src = readFileSync(bannedFile, "utf8");
  const fromFile = [];
  for (const m of src.matchAll(/export\s+const\s+([\w$]+)[^=;]*=\s*/g)) {
    const i = m.index + m[0].length;
    let end;
    if (src[i] === "[" || src[i] === "{") end = skipBalanced(src, i);
    else {
      const paren = src.indexOf("(", i);
      const semi = src.indexOf(";", i);
      if (paren === -1 || (semi !== -1 && semi < paren)) continue;
      end = skipBalanced(src, paren);
    }
    const body = src.slice(i, end);
    const values = allLiterals(body, { skipKeys: true }).map((l) => l.text);
    if (/allow/i.test(m[1])) {
      if (body.startsWith("{"))
        for (const km of body.matchAll(/["']([^"']+)["']\s*:\s*\[([^\]]*)\]/g))
          allowByKey.set(km[1], new Set(allLiterals(km[2]).map((l) => norm(l.text))));
      else flavourList.push(...values);
    } else if (/opener/i.test(m[1])) openerTerms.push(...values);
    else fromFile.push(...values);
  }
  if (fromFile.length) {
    copyTerms = [...new Set(fromFile)];
    notices.push(
      `banned lists from ${show(bannedFile)}: ${plural(copyTerms.length, "copy entry")}, ` +
        `${plural(new Set(openerTerms).size, "opener-only entry")}, ${plural(allowByKey.size, "per-string allowance")}`,
    );
  } else
    notices.push(`${show(bannedFile)} exports no string lists; using the built-in §17.11 list`);
} else {
  notices.push(
    `packages/copy/src/banned.ts not written yet; using the built-in §17.11 list (${copyTerms.length} entries)`,
  );
}

/** Same normalisation as banned.ts `normaliseForMatch`, so the guard and the app agree on what matches. */
function norm(s) {
  return s
    .normalize("NFC")
    .replace(/[\u200B-\u200D\u00AD\u2060\uFEFF]/g, "")
    .replace(/\u093C/g, "")
    .replace(/\u0901/g, "\u0902")
    .toLowerCase()
    .replace(/['\u2019\u2018`\u00B4\u02BC]/g, "")
    .replace(/[-\u2010-\u2014_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const W = "[\\p{L}\\p{M}\\p{N}]";
function compile(terms) {
  return [...new Set(terms)]
    .map((term) => {
      const n = norm(term);
      if (!n) return null;
      const body = n
        .split(/(\{[^}]+\})/)
        .map((part) => (/^\{[^}]+\}$/.test(part) ? "\\S+" : esc(part)))
        .join("");
      return { term, key: n, re: new RegExp(`(?<!${W})${body}(?!${W})`, "u") };
    })
    .filter(Boolean);
}
const COPY_RE = compile(copyTerms);
const OPENER_RE = compile([...openerTerms, ...copyTerms]);
const flavour = new Set(flavourList.map(norm));
const NEGATION =
  /(^|\s)(never|dont|do not|not|no|avoid|without|nahi|nahin|mat|kabhi nahi|नहीं|मत|कभी नहीं)(\s|$)/u;
let promptNegations = 0;

function scanText(
  file,
  text,
  line,
  { list = COPY_RE, deck = false, allow = null, where = "", prompt = false } = {},
) {
  const t = norm(text);
  for (const { term, key, re } of list) {
    if (deck && flavour.has(key)) continue;
    if (allow?.has(key)) continue;
    const m = re.exec(t);
    if (!m) continue;
    if (prompt) {
      // Prompts may tell the model what NOT to write ("Never mention … death"): a negation earlier in the same
      // sentence makes it an instruction, not copy.
      const sentenceStart =
        Math.max(...[".", "!", "?", ";", "\n"].map((c) => t.lastIndexOf(c, m.index))) + 1;
      if (NEGATION.test(t.slice(sentenceStart, m.index))) {
        promptNegations++;
        continue;
      }
    }
    const excerpt = t.length > 70 ? t.slice(Math.max(0, m.index - 25), m.index + 45) + "…" : t;
    fail(file, line, `banned "${term}"${where ? ` in ${where}` : ""}: ${JSON.stringify(excerpt)}`);
  }
}
const ignored = (lines, line) =>
  /copy-lint-ignore(?!-next)/.test(lines[line - 1] ?? "") ||
  /copy-lint-ignore-next-line/.test(lines[line - 2] ?? "");

// ---- collect files -----------------------------------------------------------------------------------------
const files = {
  strings: [],
  templates: [],
  prompts: [],
  decksJson: [],
  decksTs: [],
  localesJson: [],
};
const LOCALES = ["en", "hinglish", "hi"];
const localeFiles = new Map(); // locale → file
if (existsSync(COPY)) {
  for (const f of readdirSync(COPY)) {
    const m = /^(?:strings\.)?(en|hinglish|hi)\.(ts|json)$/.exec(f);
    if (m) {
      files.strings.push(join(COPY, f));
      if (!localeFiles.has(m[1]) || f.startsWith("strings.")) localeFiles.set(m[1], join(COPY, f));
    } else if (/^strings\.[\w-]+\.ts$/.test(f)) files.strings.push(join(COPY, f));
  }
  if (existsSync(join(COPY, "templates.ts"))) files.templates.push(join(COPY, "templates.ts"));
  files.prompts = walk(join(COPY, "prompts"), (p) => p.endsWith(".md"));
}
for (const f of LOCALES.map((l) => join(BASE, "packages/copy", `${l}.json`)))
  if (existsSync(f)) files.strings.push(f);
if (existsSync(GAMES)) {
  files.decksJson = walk(join(GAMES, "decks"), (p) => p.endsWith(".json"));
  files.decksTs = walk(GAMES, (p) => /(^|\/)deck[^/]*\.ts$/.test(p) && !/\.test\.ts$/.test(p));
}
files.localesJson = walk(join(BASE, "apps/web/src"), (p) => /\/locales\/[^/]+\.json$/.test(p));
// feature-local UI strings (spec-decisions #33): apps/web/src/features/<name>/strings.ts
files.featureStrings = walk(join(BASE, "apps/web/src/features"), (p) => /\/strings\.ts$/.test(p));
const total = Object.values(files).reduce((n, l) => n + l.length, 0);

// ---- 1. banned words -------------------------------------------------------------------------------------------
const stringMaps = new Map(); // file → Map(key → {value,line,vline})
for (const file of files.strings.filter((f) => f.endsWith(".ts"))) {
  const src = readFileSync(file, "utf8");
  const lines = src.split("\n");
  const map = parseLocaleTs(src);
  stringMaps.set(file, map);
  const allowAt = new Map(); // value line → allowed terms (BANNED_COPY_ALLOW)
  for (const [key, v] of map ?? [])
    if (allowByKey.has(key) && v.vline) allowAt.set(v.vline, allowByKey.get(key));
  for (const lit of allLiterals(src, { skipKeys: true }))
    if (!ignored(lines, lit.line))
      scanText(file, lit.text, lit.line, { allow: allowAt.get(lit.line) ?? null });
}
// Feature string tables: banned words in every literal, and key parity across en / hinglish / hi.
for (const file of files.featureStrings) {
  const src = readFileSync(file, "utf8");
  const lines = src.split("\n");
  for (const lit of allLiterals(src, { skipKeys: true }))
    if (!ignored(lines, lit.line)) scanText(file, lit.text, lit.line, {});
  const parts = src.split(/\b(en|hinglish|hi)\s*:\s*\{/);
  const keysOf = new Map();
  for (let i = 1; i + 1 < parts.length; i += 2) {
    const body = parts[i + 1].split(/\n\s{0,4}\}/)[0];
    keysOf.set(parts[i], new Set([...body.matchAll(/^\s+["']?([A-Za-z_][\w.-]*)["']?\s*:/gm)].map((m) => m[1])));
  }
  const en = keysOf.get("en");
  if (en) {
    for (const l of ["hinglish", "hi"]) {
      const other = keysOf.get(l);
      if (!other) {
        fail(file, 1, `feature strings: missing ${l} table`);
        continue;
      }
      for (const k of en) if (!other.has(k)) fail(file, 1, `feature strings: key "${k}" missing in ${l}`);
    }
  }
}
for (const file of files.templates) {
  const src = readFileSync(file, "utf8");
  const lines = src.split("\n");
  for (const lit of allLiterals(src, { skipKeys: true })) {
    if (ignored(lines, lit.line)) continue;
    // Template openers (`text: "…"`) are AI-draft stand-ins: they get the opener list too (§14.6, FR-AI-005).
    const isOpener = /\btext\s*:\s*$/.test(src.slice(Math.max(0, lit.index - 20), lit.index));
    scanText(file, lit.text, lit.line, { list: isOpener ? OPENER_RE : COPY_RE });
  }
}
for (const file of files.decksTs) {
  const src = readFileSync(file, "utf8");
  const lines = src.split("\n");
  for (const lit of allLiterals(src, { skipKeys: true }))
    if (!ignored(lines, lit.line)) scanText(file, lit.text, lit.line, { deck: true });
}
for (const file of [
  ...files.decksJson,
  ...files.localesJson,
  ...files.strings.filter((f) => f.endsWith(".json")),
]) {
  const raw = readFileSync(file, "utf8");
  let data;
  try {
    data = JSON.parse(raw);
  } catch (e) {
    fail(file, 1, `invalid JSON: ${e.message}`);
    continue;
  }
  const flat = flattenJson(data);
  for (const [key, v] of flat) {
    const idx = raw.indexOf(JSON.stringify(v.value).slice(1, -1));
    v.line = idx >= 0 ? lineOf(raw, idx) : 1;
    const id = key.split(".")[0];
    scanText(file, v.value, v.line, {
      deck: files.decksJson.includes(file),
      where: key,
      allow: allowByKey.get(id) ?? null,
    });
  }
  if (files.strings.includes(file)) stringMaps.set(file, flat);
}
for (const file of files.prompts) {
  const lines = readFileSync(file, "utf8").split("\n");
  let off = false;
  let negativeList = false; // inside the items of a "Never include:" / "Avoid:" list
  lines.forEach((text, k) => {
    if (/<!--\s*copy-lint:off\s*-->/.test(text)) off = true;
    if (/<!--\s*copy-lint:on\s*-->/.test(text)) {
      off = false;
      return;
    }
    const isItem = /^\s*([-*+]|\d+[.)])\s/.test(text);
    if (!isItem)
      negativeList =
        /:\s*(\*\*)?\s*$/.test(text) && NEGATION.test(norm(text).replace(/[*:]/g, " "));
    if (off || /copy-lint-ignore/.test(text)) return;
    if (isItem && negativeList) {
      // An item of a negative list is an instruction to the model, not copy (counted like a negation).
      if (COPY_RE.some(({ re }) => re.test(norm(text)))) promptNegations++;
      return;
    }
    scanText(file, text, k + 1, { prompt: true });
  });
}
if (promptNegations)
  notices.push(
    `${plural(promptNegations, "banned term")} in prompts allowed as negative instructions ("never mention …")`,
  );

// ---- 2. key parity ---------------------------------------------------------------------------------------------
const present = LOCALES.filter((l) => localeFiles.has(l) && stringMaps.get(localeFiles.get(l)));
if (present.length >= 2) {
  const keysOf = (l) => new Set([...stringMaps.get(localeFiles.get(l)).keys()]);
  const union = new Set(present.flatMap((l) => [...keysOf(l)]));
  for (const l of present) {
    const have = keysOf(l);
    const missing = [...union].filter((k) => !have.has(k));
    if (missing.length)
      fail(
        localeFiles.get(l),
        1,
        `${plural(missing.length, "key")} missing in ${l}: ${missing.slice(0, 12).join(", ")}${missing.length > 12 ? ", …" : ""}`,
      );
  }
}
for (const l of LOCALES.filter((x) => !present.includes(x))) {
  if (present.length)
    (l === "hi" ? warnings : findings).push(
      `${l} string file not found in packages/copy/src (expected strings.${l}.ts)${l === "hi" ? " — Hindi is stretch; parity is checked once the file exists" : ""}`,
    );
}

// ---- 3. length limits ---------------------------------------------------------------------------------------------
const WA_KEY = /(^|[._-])(CP-WA-|wa|whatsapp|wame|share)([._-]|\d|$)|^CP-WA-/i;
for (const [file, map] of stringMaps) {
  if (!map) continue;
  const lines = existsSync(file) ? readFileSync(file, "utf8").split("\n") : [];
  for (const [key, { value, line }] of map) {
    if (typeof value !== "string") continue;
    if (WA_KEY.test(key) && value.length > 2000)
      fail(
        file,
        line,
        `wa.me text "${key}" is ${value.length} characters (max 2,000, FR-LINK-009)`,
      );
    const osdTagged =
      /osd/i.test(key) ||
      /@osd\b/.test(lines[line - 1] ?? "") ||
      /@osd\b/.test(lines[line - 2] ?? "");
    if (osdTagged)
      for (const part of value.split("\n"))
        if ([...part].length > 32)
          fail(
            file,
            line,
            `OSD line in "${key}" is ${[...part].length} characters (max 32): ${JSON.stringify(part)}`,
          );
  }
}

// ---- output -------------------------------------------------------------------------------------------------------
console.log(label);
for (const n of notices) console.log(`  note  ${n}`);
if (!total) {
  console.log(
    `${label} nothing to check yet: no copy files (packages/copy/src/strings.*.ts, templates.ts, prompts/*.md) ` +
      `or game decks (packages/games/src/decks/*.json) exist.`,
  );
  process.exit(0);
}
console.log(
  `  scanned ${plural(files.strings.length, "string file")}, ${plural(files.templates.length, "template file")}, ` +
    `${plural(files.prompts.length, "prompt")}, ${plural(files.decksJson.length + files.decksTs.length, "deck")}, ` +
    `${plural(files.localesJson.length, "locale JSON")}`,
);
for (const w of warnings) console.log(`  warn  ${w}`);
if (findings.length) {
  console.log(`${label} FAILED: ${plural(findings.length, "problem")}`);
  for (const f of findings) console.log(`  FAIL  ${f}`);
  console.log(
    `\nTone rules: docs/guidelines/voice-and-culture.md. Ghost means drifted, never dead; it teases, never threatens.`,
  );
  process.exit(1);
}
console.log(`${label} OK.`);
