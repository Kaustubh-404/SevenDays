#!/usr/bin/env node
// Guard G8 fallback secrets scan (§19.3). CI runs gitleaks too; this script needs nothing but Node 24.
//
//   node scripts/guards/secrets-scan.mjs                 # every tracked + untracked (not ignored) file
//   node scripts/guards/secrets-scan.mjs --staged        # staged files only (pre-commit)
//   node scripts/guards/secrets-scan.mjs --dir apps/web/.next/static --bundle   # a build output (client bundle)
//   node scripts/guards/secrets-scan.mjs path/a path/b   # explicit files or directories
//
// Finds: Anthropic keys (sk-ant-…), Supabase secret keys (sb_secret_…), JWTs whose payload has
// role = service_role, private key blocks, AWS access keys and secret keys. `--bundle` also flags any
// `sb_secret_` / `sk-ant-` prefix at all and the literal variable name SUPABASE_SERVICE_ROLE_KEY.
// Ignores .env.example (empty placeholders by design). Matches are printed redacted.
// Exit 0 = clean (or nothing to scan); 1 = secret found; 2 = usage error.
import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { ROOT, args, lineOf, plural, rel, repoFiles, stagedFiles, walk } from "./lib.mjs";

const opts = args();
const label = "[G8 secrets-scan]";
const bundle = Boolean(opts.bundle);

const IGNORE = [
  /(^|\/)\.env\.example$/,
  /(^|\/)pnpm-lock\.yaml$/,
  /\.(png|jpe?g|webp|gif|ico|mp4|webm|woff2?|ttf|otf|pdf|zip|gz)$/i,
];
const MAX_BYTES = 5 * 1024 * 1024;

const b64urlDecode = (s) => {
  try {
    return Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  } catch {
    return "";
  }
};

const RULES = [
  { id: "anthropic-api-key", re: /sk-ant-[A-Za-z0-9_-]{20,}/g },
  { id: "supabase-secret-key", re: /sb_secret_[A-Za-z0-9_-]{16,}/g },
  {
    id: "supabase-service-role-jwt",
    re: /eyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{8,}/g,
    check: (m) => {
      const payload = b64urlDecode(m[1]);
      return /"role"\s*:\s*"service_role"/.test(payload);
    },
  },
  {
    id: "private-key-block",
    re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----/g,
  },
  { id: "aws-access-key-id", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  {
    id: "aws-secret-access-key",
    re: /aws_?secret_?access_?key["']?\s*[:=]\s*["']?([A-Za-z0-9/+=]{40})(?![A-Za-z0-9/+=])/gi,
  },
  {
    id: "env-secret-assignment",
    // A real value assigned to one of our secret env names, e.g. in a committed .env or a script.
    re: /\b(SUPABASE_SERVICE_ROLE_KEY|ANTHROPIC_API_KEY|CRON_SECRET|LINK_TOKEN_SECRET|DEMO_INVITE_TOKEN|SUPABASE_DB_PASSWORD|AWS_SECRET_ACCESS_KEY)\s*=\s*["']?([A-Za-z0-9_\-+/=.]{16,})/g,
    check: (m) => !/^(your|xxx|changeme|example|placeholder|<)/i.test(m[2]),
  },
];
const BUNDLE_RULES = [
  // A key needs material after its prefix; the bare prefix strings appear inside SDK code (e.g. supabase-js checks
  // `startsWith("sb_secret_")`), which is not a leak.
  { id: "bundle-sk-ant-key", re: /sk-ant-[A-Za-z0-9_-]{16,}/g },
  { id: "bundle-sb-secret-key", re: /sb_secret_[A-Za-z0-9_-]{16,}/g },
  { id: "bundle-service-role-env-name", re: /SUPABASE_SERVICE_ROLE_KEY/g },
];

const redact = (s) =>
  s.length <= 12 ? s.slice(0, 4) + "…" : `${s.slice(0, 10)}…(${s.length} chars)`;

function targets() {
  if (opts.dir) {
    const d = resolve(ROOT, opts.dir);
    if (!existsSync(d)) return { list: [], why: `${opts.dir} does not exist (build first)` };
    return {
      list: walk(d, () => true, []).map((p) => ({
        path: p,
        show: p.startsWith(ROOT) ? rel(p) : p,
      })),
      why: "",
    };
  }
  if (opts._.length) {
    const list = [];
    for (const a of opts._) {
      const p = resolve(process.cwd(), a);
      if (!existsSync(p)) continue;
      if (statSync(p).isDirectory()) list.push(...walk(p).map((f) => ({ path: f, show: f })));
      else list.push({ path: p, show: a });
    }
    return { list, why: "" };
  }
  const files = opts.staged ? stagedFiles() : repoFiles();
  return {
    list: files.map((f) => ({ path: resolve(ROOT, f), show: f })),
    why: opts.staged ? "no staged files" : "no files",
  };
}

const { list, why } = targets();
if (!list.length) {
  console.log(`${label} nothing to check yet: ${why || "no files"}.`);
  process.exit(0);
}

const findings = [];
let scanned = 0;
for (const { path, show } of list) {
  if (IGNORE.some((re) => re.test(show))) continue;
  let buf;
  try {
    if (statSync(path).size > MAX_BYTES) continue;
    buf = readFileSync(path);
  } catch {
    continue;
  }
  if (buf.includes(0)) continue; // binary
  const text = buf.toString("utf8");
  scanned++;
  for (const rule of bundle ? [...RULES, ...BUNDLE_RULES] : RULES) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(text))) {
      if (rule.check && !rule.check(m)) continue;
      findings.push({
        file: show,
        line: lineOf(text, m.index),
        rule: rule.id,
        match: redact(m[0]),
      });
    }
  }
}

console.log(
  `${label} scanned ${plural(scanned, "file")}${opts.dir ? ` in ${opts.dir}` : opts.staged ? " (staged)" : ""}`,
);
if (findings.length) {
  console.log(`${label} FAILED: ${plural(findings.length, "possible secret")}`);
  for (const f of findings) console.log(`  FAIL  ${f.file}:${f.line}  ${f.rule}  ${f.match}`);
  console.log(
    `\nRemove the value, keep secrets in apps/web/.env.local (git-ignored) or the Vercel env (Sensitive).\n` +
      `If it was ever committed or deployed, rotate it now: docs/runbooks/secret-leak.md.`,
  );
  process.exit(1);
}
console.log(`${label} OK: no secrets found.`);
