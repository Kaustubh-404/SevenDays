# Operations settings checklist

Dev A works through this on Day 1 for both projects (`sd-dev`, `sd-prod`) and adds a screenshot for each item next to this file. Screenshots must not show keys, secret values or personal data: crop or blur them. Spec: §16.2, §16.3, §16.5.

## Supabase (spec §16.3)

- [ ] **Projects:** `sd-dev` and `sd-prod` created in **`ap-south-1` (Mumbai)**.
  Screenshot: `docs/ops/supabase-projects.png` (add here)
- [ ] **Auth:** anonymous sign-ins enabled.
  Screenshot: `docs/ops/auth-anonymous.png` (add here)
- [ ] **Auth:** anonymous sign-in rate limit raised from **30/h per IP to 300/h**.
  Screenshot: `docs/ops/auth-rate-limits.png` (add here)
- [ ] **Auth:** manual identity linking enabled (for the optional "Save your Haunt").
  Screenshot: `docs/ops/auth-identity-linking.png` (add here)
- [ ] **Auth:** Site URL and redirect URLs set (production URL and the Vercel preview wildcard).
  Screenshot: `docs/ops/auth-urls.png` (add here)
- [ ] **Extensions:** `ltree`, `citext`, `pgcrypto`, `pg_cron`, `pg_net` enabled.
  Screenshot: `docs/ops/extensions.png` (add here)
- [ ] **Realtime:** private channels enabled; RLS policies on `realtime.messages` applied (`0008_rls.sql`).
  Screenshot: `docs/ops/realtime-private.png` (add here)
- [ ] **Storage:** bucket `polaroids` is **private**, 2 MB limit, `image/webp` and `image/jpeg` only.
  Screenshot: `docs/ops/storage-polaroids.png` (add here)
- [ ] **Cron:** Vault secrets `sweep_url` and `cron_secret` created; jobs `sweep` (every 5 minutes) and `stats-reconcile` (hourly) listed in `cron.job` (`0009_cron.sql`).
  Screenshot: `docs/ops/cron-jobs.png` (add here)
- [ ] **Advisors:** security and performance advisors run after each migration batch; no unresolved errors.
  Screenshot: `docs/ops/advisors.png` (add here)
- [ ] **Plan:** both projects on **Free** (decision 2026-12-02). Upgrade `sd-prod` to Pro when a pause or limit bites, or before commercial launch; log it in `docs/runbooks/ops-log.md`.
  Screenshot: `docs/ops/supabase-plan.png` (add here)

## Vercel (spec §16.2)

- [ ] **Project:** framework Next.js; root `apps/web`; install `pnpm install`; build `pnpm turbo run build --filter=web`.
  Screenshot: `docs/ops/vercel-project.png` (add here)
- [ ] **Function region:** `bom1` (Mumbai), or the default with the latency noted if Hobby doesn't allow it.
  Screenshot: `docs/ops/vercel-region.png` (add here)
- [ ] **Node version:** 24.x.
  Screenshot: `docs/ops/vercel-node.png` (add here)
- [ ] **Env vars:** every name in `.env.example`; secrets marked **Sensitive**; separate Production and Preview values for the Supabase keys; `DRAFT_MODE=live` in Production, `mock` in Preview.
  Screenshot: `docs/ops/vercel-env.png` (add here, names only)
- [ ] **Cron:** `vercel.json` has `/api/health` at `0 3 * * *`; visible under Cron Jobs.
  Screenshot: `docs/ops/vercel-cron.png` (add here)
- [ ] **Headers:** CSP and security headers from `next.config.ts` present on a production response (`curl -sI`).
  Screenshot: `docs/ops/vercel-headers.png` (add here)
- [ ] **Usage:** the usage page checked at every merge window (Hobby: 1M invocations, 4 active-CPU hours a month).
  Screenshot: `docs/ops/vercel-usage.png` (add here)

## Anthropic (spec §16.9)

- [ ] **Spend limit:** monthly limit set on the Console (e.g. $20).
  Screenshot: `docs/ops/anthropic-spend-limit.png` (add here)

## Keep-alive (spec §16.5)

- [ ] **Vercel daily cron** → `/api/health` (a real database query) runs.
  Screenshot: `docs/ops/keepalive-vercel.png` (add here)
- [ ] **GitHub Actions** `.github/workflows/keepalive.yml` (`17 */12 * * *`): the repository variable **`PROD_URL`** is set (Settings → Secrets and variables → Actions → Variables), and the first manual run is green.
  Screenshot: `docs/ops/keepalive-github.png` (add here)
- [ ] **Railway cron** `railway/keepalive` (every 6 hours) deployed with `RAILWAY_HEALTH_URL=https://<prod>/api/health`; the first run is green (see `railway/keepalive/README.md`).
  Screenshot: `docs/ops/keepalive-railway.png` (add here)
- [ ] **pg_cron** `sweep` shows recent successful runs in `cron.job_run_details`.
  Screenshot: `docs/ops/keepalive-pgcron.png` (add here)
- [ ] **Calendar reminder:** one team member opens the Supabase dashboard every Monday while on the Free plan.
- [ ] **Anthropic spend cap** stays on; if hit, the app uses templates (`docs/runbooks/ai-down.md`).
