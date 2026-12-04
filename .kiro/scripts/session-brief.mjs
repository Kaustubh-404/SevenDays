#!/usr/bin/env node
// Kiro SessionStart hook (.kiro/hooks/session-brief.json). Whatever this prints on stdout is added to the
// agent's context, so keep it short: the branch, the module it maps to, and what is uncommitted.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

const git = (...args) => {
  try {
    return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
};

const out = [];
const branch = git("branch", "--show-current");
if (!branch) {
  out.push("Not a git repository yet: no branch or status to report.");
} else {
  out.push(`Branch: ${branch}`);
  const mod = /^mod\/(.+)$/.exec(branch)?.[1];
  if (mod) {
    const spec = `.kiro/specs/${mod}`;
    const doc = `docs/modules/${mod}.md`;
    out.push(
      existsSync(spec)
        ? `Module branch. Work from ${spec}/tasks.md; the module doc is ${doc}.`
        : `Module branch, but ${spec}/ does not exist yet. Create the spec before writing code.`,
    );
  } else if (branch === "main") {
    out.push("You are on main. Create mod/<module> or fix/<slug> before changing code.");
  }
  const status = git("status", "--short").split("\n").filter(Boolean);
  out.push(
    status.length
      ? `Uncommitted changes (${status.length}):\n${status.slice(0, 20).join("\n")}`
      : "Working tree clean.",
  );
}
out.push("Before you finish: pnpm typecheck && pnpm lint && pnpm test && pnpm test:props && pnpm trace:check");
process.stdout.write(`${out.join("\n")}\n`);
