#!/usr/bin/env node
// Kiro PreToolUse hook (.kiro/hooks/block-risky-shell.json). Any non-zero exit blocks the shell command,
// and stderr tells the agent why. Each rule mirrors a team rule in CONTRIBUTING.md or .kiro/steering.
const RULES = [
  {
    re: /supabase\s+db\s+push|pnpm\s+(run\s+)?db:push|--linked\b/,
    why: "Only owner A pushes migrations to hosted Supabase projects, after a manual pg_dump. Use `pnpm db:reset` locally.",
  },
  {
    re: /--no-verify\b|LEFTHOOK=0/,
    why: "Don't skip the lefthook guards (G1, G2, G3, G8, commit-msg). Fix what they report instead.",
  },
  {
    re: /git\s+push\b.*(\s--force\b|\s-f\b|--force-with-lease)/,
    why: "No force pushes. Rebase on main and push normally, or ask a human.",
  },
  {
    re: /(cat|less|more|head|tail|bat|type)\s+[^|;&]*\.env(\.local|\.production)?\b(?!\.example)/,
    why: "Don't read .env files into the session: they hold keys. Variable names are in .env.example.",
  },
];

let raw = "";
if (!process.stdin.isTTY) for await (const chunk of process.stdin) raw += chunk;
let input = "";
try {
  const event = JSON.parse(raw || "{}");
  input = JSON.stringify(event.tool_input ?? event);
} catch {
  input = raw;
}

const hit = RULES.find((r) => r.re.test(input));
if (hit) {
  process.stderr.write(`Blocked by .kiro/hooks/block-risky-shell.json: ${hit.why}\n`);
  process.exit(2);
}
process.exit(0);
