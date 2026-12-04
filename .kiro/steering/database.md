---
inclusion: fileMatch
fileMatchPattern: ["supabase/**", "scripts/guards/column-allowlist.json", "scripts/setup-cron.sql"]
---

# Database (Supabase Postgres)

- **Owner A only** edits `supabase/migrations/` and pushes to hosted projects. Others open a PR.
- Migrations are numbered (`0012_<name>.sql`) and never edited after they ship; add a new one.
- **The schema has nowhere to put a ghost.** No column named like `ghost|phone|contact|email|address|
  real_name|tel|mobile|note` unless allowlisted; every text/jsonb column must be in
  `scripts/guards/column-allowlist.json`. G1 (`node scripts/guards/migration-pii-check.mjs`) enforces both.
- **RLS:** clients get no insert/update/delete policies (writes go through `/api/*` with the service role).
  Haunt reads are bonds-only. `using (true)` only on `stats`, and any new one needs an explicit comment from A.
- SQL twins of TypeScript rules (e.g. `candle_flame` = `flameNow` within 1e-9) change together, pinned by a
  property and an integration test.
- **Production migrations:** take a manual `pg_dump` first and write the rollback step in the PR.
- Local loop: `pnpm db:start` → `pnpm db:reset` (migrations + `seed.sql`) → `pnpm test:integration`.
- Never run `supabase db push` or `pnpm db:push` from an agent session.
