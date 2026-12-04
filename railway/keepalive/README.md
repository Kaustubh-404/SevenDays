# `railway/keepalive`: the Railway cron ping

One of the three independent keep-alive schedulers for the free-tier production database (spec §16.5,
FR-OPS-003). It runs `curl -fsS "$RAILWAY_HEALTH_URL"` every 6 hours and exits. It does not depend on Vercel or
GitHub, so it still runs if either of them stops.

| Scheduler | Where | Schedule |
|---|---|---|
| Vercel cron | `apps/web/vercel.json` | daily, 03:00 UTC |
| GitHub Actions | `.github/workflows/keepalive.yml` (repository variable `PROD_URL`) | `17 */12 * * *` |
| Railway cron | this folder | `0 */6 * * *` |

`/api/health` runs a real database query, so each ping counts as activity (FR-OPS-001).

## Files

- `railway.json`: Railway config-as-code. It builds the `Dockerfile` and sets `cronSchedule: "0 */6 * * *"`.
  `restartPolicyType: NEVER` is set because a cron job should exit, not restart.
- `Dockerfile`: a `curlimages/curl` image that pings `$RAILWAY_HEALTH_URL` (3 retries, 30 s timeout) and exits.
  It exits with an error if the variable is empty or the health check fails, so a failed run shows in Railway.

## Set up (once, about 5 minutes)

1. In Railway, create a new service in the team's existing project: **New → GitHub Repo → seven-days**.
2. In the service settings:
   - **Root Directory:** `railway/keepalive`
   - **Config file path:** `railway/keepalive/railway.json` (Railway reads it from the root directory as well).
3. Under **Variables**, add `RAILWAY_HEALTH_URL` = `https://<production domain>/api/health`.
   This URL is not a secret.
4. Deploy. Check that **Settings → Cron Schedule** shows `0 */6 * * *`.
5. Use **Run now**, or wait for the next run, then check the deployment logs for `{"ok":true}`.
6. Add a line to `docs/runbooks/ops-log.md` (date, who, "Railway keep-alive enabled").

## Checking that it works

- Railway logs show one short run every 6 hours, each ending in `{"ok":true}`.
- If a run fails, the `curl` error is in the log. A `503` usually means the Supabase project is paused:
  see `docs/runbooks/supabase-paused.md`.
- The Railway cron needs at least 5 minutes between runs, and run times are in UTC.

## Cost

It runs on the team's existing Railway subscription: one container for a few seconds, four times a day, so
there is no meaningful extra cost (§16.9).
