// Shared helpers for the repository guards (§19.3). Node 24 stdlib only.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Directories no guard ever walks into. */
export const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  ".next-a",
  ".next-b",
  ".next-c",
  ".next-d",
  ".next-e",
  ".turbo",
  "dist",
  "coverage",
  "playwright-report",
  "test-results",
  ".code-review-graph",
  "seed-contacts",
  ".temp",
  ".branches",
]);

export const rel = (p) => relative(ROOT, p).split(sep).join("/");
export const abs = (p) => (p.startsWith("/") ? p : join(ROOT, p));

export function args(argv = process.argv.slice(2)) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=", 2);
      if (v !== undefined) out[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith("--")) out[k] = argv[++i];
      else out[k] = true;
    } else out._.push(a);
  }
  return out;
}

/** Recursively list files under `dir` (absolute paths), skipping SKIP_DIRS. */
export function walk(dir, filter = () => true, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name), filter, out);
    } else if (entry.isFile()) {
      const p = join(dir, entry.name);
      if (filter(p)) out.push(p);
    }
  }
  return out;
}

export function read(p) {
  return readFileSync(abs(p), "utf8");
}

export function isFile(p) {
  try {
    return statSync(abs(p)).isFile();
  } catch {
    return false;
  }
}

export function git(argv, opts = {}) {
  try {
    return execFileSync("git", argv, {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      ...opts,
    });
  } catch {
    return null;
  }
}

/** Files git knows about (tracked + untracked-not-ignored). Falls back to a walk outside git. */
export function repoFiles() {
  const out = git(["ls-files", "--cached", "--others", "--exclude-standard", "-z"]);
  if (out === null) return walk(ROOT).map(rel);
  return out
    .split("\0")
    .filter(Boolean)
    .filter((f) => !f.split("/").some((seg) => SKIP_DIRS.has(seg)))
    .filter((f) => isFile(f));
}

export function stagedFiles() {
  const out = git(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"]);
  return out ? out.split("\0").filter(Boolean) : [];
}

/**
 * Changed files for "what did this branch touch": staged files when there are any,
 * else the diff against origin/main (or main), else the working-tree changes.
 */
export function changedFiles({ base } = {}) {
  const staged = stagedFiles();
  if (staged.length) return { files: staged, source: "staged" };
  for (const ref of [base, "origin/main", "main"].filter(Boolean)) {
    if (git(["rev-parse", "--verify", "--quiet", ref]) === null) continue;
    const mb = git(["merge-base", "HEAD", ref])?.trim();
    if (!mb) continue;
    const out = git(["diff", "--name-only", "--diff-filter=ACMR", "-z", mb]);
    if (out !== null) return { files: out.split("\0").filter(Boolean), source: `diff ${ref}` };
  }
  const wt = git(["ls-files", "--modified", "--others", "--exclude-standard", "-z"]);
  return { files: wt ? wt.split("\0").filter(Boolean) : [], source: "working tree" };
}

export const log = (...a) => console.log(...a);
export const warn = (...a) => console.warn(...a);

/** Print a header line in a consistent format. */
export function banner(id, title) {
  log(`\n[${id}] ${title}`);
}

export function plural(n, word) {
  if (n === 1) return `${n} ${word}`;
  return `${n} ${/[^aeiou]y$/.test(word) ? word.slice(0, -1) + "ies" : word + "s"}`;
}

/** 1-based line number of a string offset. */
export function lineOf(text, index) {
  let n = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}
