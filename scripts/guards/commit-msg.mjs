#!/usr/bin/env node
// commit-msg hook (§0.2 rule 5, §11.2): Conventional Commits, with requirement IDs on feature and fix commits.
//
//   node scripts/guards/commit-msg.mjs .git/COMMIT_EDITMSG
//
// Fails (exit 1) when the subject is not `type(scope)?: summary`. Warns when a feat/fix/perf commit names no
// FR-/P-/E2E- ID, e.g. `feat(curse): claim invite atomically [FR-CURSE-004]`.
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.log("[commit-msg] usage: commit-msg.mjs <message file>");
  process.exit(0);
}
const msg = readFileSync(file, "utf8")
  .split("\n")
  .filter((l) => !l.startsWith("#"))
  .join("\n")
  .trim();
const subject = msg.split("\n")[0] ?? "";
if (/^(Merge|Revert|fixup!|squash!)/.test(subject)) process.exit(0);

const CC =
  /^(feat|fix|docs|test|chore|refactor|perf|ci|build|style|revert|ops)(\([a-z0-9._/-]+\))?!?: \S.{0,99}$/;
if (!CC.test(subject)) {
  console.log(`[commit-msg] "${subject}" is not a Conventional Commit.`);
  console.log(
    `  Use: feat(curse): claim invite atomically [FR-CURSE-004]   (types: feat fix docs test chore refactor perf ci build style revert ops)`,
  );
  process.exit(1);
}
if (
  /^(feat|fix|perf)/.test(subject) &&
  !/\b(FR-[A-Z0-9-]+-\d{3}|P-[A-Z]+(-[a-z]+)?-[a-z]|E2E-\d{2})\b/.test(msg)
)
  console.log(
    `[commit-msg] warning: "${subject}" names no requirement ID ([FR-…], [P-…] or [E2E-…]).`,
  );
process.exit(0);
