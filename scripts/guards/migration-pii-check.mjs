#!/usr/bin/env node
// Guard G1 (schema half): block migrations that could store a ghost's identity (§15.3, §15.4 layer 1, §19.3).
//
//   node scripts/guards/migration-pii-check.mjs [--dir <migrations dir>] [--allowlist <json>] [--json] [--list]
//   MIGRATIONS_DIR=/tmp/x node scripts/guards/migration-pii-check.mjs
//
// Fails (exit 1) when a migration:
//   1. adds a column whose name looks like personal data (ghost, phone, contact, email, address, mobile,
//      whatsapp, tel, note, name) unless it is on `piiNameAllowlist`, or its type cannot hold a name or a number
//      (timestamps, booleans, uuid, smallint, enums created in the migrations);
//   2. adds ANY text-like (text, varchar, char, citext, xml) or json/jsonb column that is not on `textColumns`.
// Both lists live in scripts/guards/column-allowlist.json and are derived from spec §15.3 and the §12 DDL.
// Exit 0 = clean or nothing to check yet; 1 = violations; 2 = usage or read error.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROOT, args, lineOf, plural, rel } from "./lib.mjs";

const opts = args();
const dir = resolve(opts.dir ?? process.env.MIGRATIONS_DIR ?? join(ROOT, "supabase", "migrations"));
const allowPath = resolve(
  opts.allowlist ?? join(ROOT, "scripts", "guards", "column-allowlist.json"),
);

let allow;
try {
  allow = JSON.parse(readFileSync(allowPath, "utf8"));
} catch (e) {
  console.error(`[G1 migration-pii-check] cannot read allowlist ${allowPath}: ${e.message}`);
  process.exit(2);
}
const TEXT_ALLOW = new Set(Object.keys(allow.textColumns ?? {}));
const NAME_ALLOW = new Set(Object.keys(allow.piiNameAllowlist ?? {}));
const SAFE_TYPES = new Set(allow.safeTypes?.types ?? []);

const TEXT_TYPES = new Set([
  "text",
  "varchar",
  "char",
  "bpchar",
  "citext",
  "json",
  "jsonb",
  "xml",
  "hstore",
  "name",
]);
const PII_SUBSTR = [
  "ghost",
  "phone",
  "contact",
  "email",
  "address",
  "mobile",
  "whatsapp",
  "msisdn",
  "surname",
];
const PII_SEGMENT = new Set(["tel", "note", "notes", "name", "names"]);

function piiHit(col) {
  const c = col.toLowerCase();
  const sub = PII_SUBSTR.find((t) => c.includes(t));
  if (sub) return sub;
  const seg = c.split("_").find((s) => PII_SEGMENT.has(s));
  return seg ?? null;
}

/** Blank out comments, string literals and dollar-quoted bodies, preserving offsets (so line numbers hold). */
function scrub(sql) {
  const out = sql.split("");
  const blank = (from, to) => {
    for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " ";
  };
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (ch === "-" && next === "-") {
      const end = sql.indexOf("\n", i);
      const stop = end === -1 ? sql.length : end;
      blank(i, stop);
      i = stop;
    } else if (ch === "/" && next === "*") {
      const end = sql.indexOf("*/", i + 2);
      const stop = end === -1 ? sql.length : end + 2;
      blank(i, stop);
      i = stop;
    } else if (ch === "'") {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === "'" && sql[j + 1] === "'") j += 2;
        else if (sql[j] === "'") break;
        else j++;
      }
      blank(i + 1, j);
      i = j + 1;
    } else if (ch === "$") {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i, i + 64));
      if (m) {
        const tag = m[0];
        const end = sql.indexOf(tag, i + tag.length);
        const stop = end === -1 ? sql.length : end + tag.length;
        blank(i, stop);
        i = stop;
      } else i++;
    } else i++;
  }
  return out.join("");
}

function splitTopLevel(s, sepChar = ",") {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === sepChar && depth === 0) {
      parts.push({ text: s.slice(start, i), offset: start });
      start = i + 1;
    }
  }
  parts.push({ text: s.slice(start), offset: start });
  return parts;
}

const ident = (s) => s.replace(/^"|"$/g, "").toLowerCase();
const tableKey = (q) => {
  const parts = q.split(".").map(ident);
  if (parts.length === 2 && parts[0] === "public") return parts[1];
  return parts.join(".");
};

const STOP_WORDS =
  /\s(not|null|default|primary|unique|check|references|constraint|generated|collate|deferrable|initially|using)\b/i;

function normaliseType(raw, domains) {
  let t = raw.trim().toLowerCase();
  const stop = STOP_WORDS.exec(" " + t);
  if (stop) t = (" " + t).slice(0, stop.index).trim();
  const isArray = /\[\s*\]\s*$/.test(t) || /\barray\b/.test(t);
  t = t
    .replace(/\[\s*\]/g, "")
    .replace(/\barray\b/g, "")
    .replace(/\(.*?\)/g, "")
    .trim();
  t = t.replace(/^(public|extensions|pg_catalog)\./, "");
  t = t
    .replace(/^timestamp\s+with\s+time\s+zone$/, "timestamptz")
    .replace(/^timestamp\s+without\s+time\s+zone$/, "timestamp")
    .replace(/^time\s+with\s+time\s+zone$/, "timetz")
    .replace(/^character\s+varying$/, "varchar")
    .replace(/^character$/, "char")
    .replace(/^double\s+precision$/, "float8")
    .replace(/\s+/g, " ");
  const base = domains.get(t) ?? t;
  return { type: t, base, isArray };
}

function parseColumn(def) {
  const m = /^\s*("(?:[^"]|"")+"|[A-Za-z_][A-Za-z0-9_$]*)\s+([\s\S]+)$/.exec(def);
  if (!m) return null;
  const name = ident(m[1]);
  if (/^(constraint|primary|unique|check|foreign|exclude|like|period)$/.test(name)) return null;
  return { name, rawType: m[2] };
}

function collect(file, sql, ctx) {
  const clean = scrub(sql);
  const cols = [];
  let offset = 0;
  for (const stmt of clean.split(";")) {
    const at = offset;
    offset += stmt.length + 1;
    const s = stmt.replace(/\s+/g, " ").trim();
    if (!s) continue;
    const lead = stmt.length - stmt.trimStart().length;
    const line = lineOf(sql, at + lead);

    let m = /^create\s+type\s+("?[\w.]+"?)\s+as\s+enum\b/i.exec(s);
    if (m) {
      ctx.enums.add(tableKey(m[1]));
      continue;
    }
    m = /^create\s+domain\s+("?[\w.]+"?)\s+(?:as\s+)?([\w. ]+?)(\s|\(|$)/i.exec(s);
    if (m) {
      ctx.domains.set(tableKey(m[1]), m[2].trim().toLowerCase());
      continue;
    }
    m =
      /^create\s+(?:(?:global|local)\s+)?(?:unlogged\s+|temp\s+|temporary\s+)?table\s+(?:if\s+not\s+exists\s+)?("?[\w$]+"?(?:\."?[\w$]+"?)?)\s*\(/i.exec(
        s,
      );
    if (m) {
      const table = tableKey(m[1]);
      const rawStart = stmt.indexOf("(");
      let depth = 0;
      let end = -1;
      for (let i = rawStart; i < stmt.length; i++) {
        if (stmt[i] === "(") depth++;
        else if (stmt[i] === ")" && --depth === 0) {
          end = i;
          break;
        }
      }
      const body = stmt.slice(rawStart + 1, end === -1 ? stmt.length : end);
      for (const part of splitTopLevel(body)) {
        const col = parseColumn(part.text);
        if (!col) continue;
        cols.push({
          file,
          line: lineOf(
            sql,
            at + rawStart + 1 + part.offset + (part.text.length - part.text.trimStart().length),
          ),
          table,
          ...col,
        });
      }
      continue;
    }
    m =
      /^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?("?[\w$]+"?(?:\."?[\w$]+"?)?)\s+([\s\S]+)$/i.exec(
        s,
      );
    if (m) {
      const table = tableKey(m[1]);
      for (const part of splitTopLevel(m[2])) {
        const a = part.text.trim();
        let am = /^add\s+(?:column\s+)?(?:if\s+not\s+exists\s+)?([\s\S]+)$/i.exec(a);
        if (am && !/^(constraint|primary|unique|check|foreign|exclude)\b/i.test(am[1].trim())) {
          const col = parseColumn(am[1]);
          if (col) cols.push({ file, line, table, ...col });
          continue;
        }
        am = /^alter\s+(?:column\s+)?("?[\w$]+"?)\s+(?:set\s+data\s+)?type\s+([\s\S]+)$/i.exec(a);
        if (am) {
          cols.push({ file, line, table, name: ident(am[1]), rawType: am[2], altered: true });
          continue;
        }
        am = /^rename\s+(?:column\s+)?("?[\w$]+"?)\s+to\s+("?[\w$]+"?)$/i.exec(a);
        if (am && !/^rename\s+constraint/i.test(a)) {
          cols.push({
            file,
            line,
            table,
            name: ident(am[2]),
            rawType: null,
            renamedFrom: ident(am[1]),
          });
        }
      }
    }
  }
  return cols;
}

// ---- main -------------------------------------------------------------------------------------------------
const label = "[G1 migration-pii-check]";
const showDir = (d) => (d === ROOT || d.startsWith(ROOT + "/") ? rel(d) : d);
if (!existsSync(dir)) {
  console.log(`${label} nothing to check yet: ${dir} does not exist.`);
  process.exit(0);
}
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort();
if (!files.length) {
  console.log(`${label} nothing to check yet: no .sql files in ${showDir(dir)}.`);
  process.exit(0);
}

const ctx = { enums: new Set(), domains: new Map() };
const columns = [];
for (const f of files) {
  const p = join(dir, f);
  columns.push(...collect(p.startsWith(ROOT) ? rel(p) : p, readFileSync(p, "utf8"), ctx));
}

// Remember each column's type so a later `rename` is checked against the type it already has.
const typeOf = new Map();
const violations = [];
const infos = [];
for (const c of columns) {
  const key = `${c.table}.${c.name}`;
  let t;
  if (c.rawType) {
    t = normaliseType(c.rawType, ctx.domains);
    typeOf.set(key, t);
  } else {
    t = typeOf.get(`${c.table}.${c.renamedFrom}`) ?? {
      type: "unknown",
      base: "unknown",
      isArray: false,
    };
    typeOf.set(key, t);
  }
  const where = `${c.file}:${c.line}`;
  const desc = `${key} ${t.type}${t.isArray ? "[]" : ""}${c.renamedFrom ? ` (renamed from ${c.renamedFrom})` : ""}`;
  const isText = TEXT_TYPES.has(t.base);
  const isSafe = !t.isArray && (SAFE_TYPES.has(t.base) || ctx.enums.has(t.base));

  const hit = piiHit(c.name);
  if (hit && !NAME_ALLOW.has(key)) {
    if (isSafe)
      infos.push(
        `${where}  ${desc}: name matches "${hit}" but the type cannot hold a name or number (ok)`,
      );
    else
      violations.push(
        `${where}  ${desc}: column name looks like personal data ("${hit}") and is not on piiNameAllowlist`,
      );
  }
  if (isText && !TEXT_ALLOW.has(key)) {
    violations.push(
      `${where}  ${desc}: new ${t.base} column is not on the textColumns allowlist (spec §15.3)`,
    );
  }
}

console.log(
  `${label} scanned ${plural(files.length, "migration")}, ${plural(columns.length, "column definition")} in ${showDir(dir)}`,
);
for (const i of infos) console.log(`  info  ${i}`);
if (opts.list)
  for (const [k, t] of typeOf) console.log(`  col   ${k} ${t.type}${t.isArray ? "[]" : ""}`);
if (opts.json) console.log(JSON.stringify({ files, violations, infos }, null, 2));
if (violations.length) {
  console.log(`\n${label} FAILED: ${plural(violations.length, "violation")}`);
  for (const v of violations) console.log(`  FAIL  ${v}`);
  console.log(
    `\nThe server must have nowhere to put a ghost's name or number (§15.4 layer 1).\n` +
      `If the column is legitimate: add a row to spec §15.3 with a reason, then add it to\n` +
      `${rel(allowPath)} in the same pull request (owner A reviews).`,
  );
  process.exit(1);
}
console.log(`${label} OK: no PII-looking or unlisted text/jsonb columns.`);
process.exit(0);
