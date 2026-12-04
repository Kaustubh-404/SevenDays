# Runbook: Supabase project paused

**Owner:** A · **Spec:** §16.3 step 8, §16.5, §16.8

## Symptoms

- `GET /api/health` returns `503` (or times out); `keepalive.yml` or the Railway cron reports failures.
- The Supabase dashboard shows the project as **Paused**.
- Every API route fails; `/spread` shows no data.

## Checks

1. Dashboard → project `sd-prod` (or `sd-dev`): status Paused? Free projects pause after 7 days of low activity.
2. Did the keep-alives run? GitHub → Actions → `keepalive` (twice daily); Railway → `keepalive` service logs (every 6 h); Vercel → Cron Jobs (`/api/health`, daily).

## Steps

1. **Restore** the project from the dashboard ("Restore project"; takes a few minutes).
2. **Check the cron jobs re-registered:**

   ```sql
   select jobname, schedule, active from cron.job order by jobname;
   -- expect: sweep (*/5 * * * *) and stats-reconcile (7 * * * *)
   select jobid, status, start_time from cron.job_run_details order by start_time desc limit 10;
   ```

   If missing, re-apply `supabase/migrations/0009_cron.sql` (Dev A) and check the Vault secrets `sweep_url` and `cron_secret` exist.
3. **Reconcile the counters:** `select public.recompute_stats();` (or wait for the hourly `stats-reconcile`), then check `stats_drift_log` for drift.
4. **Consider upgrading `sd-prod` to Pro ($25/month) immediately.** A pause in production is exactly the trigger named in spec §16.3. Record the decision.
5. Fix whichever keep-alive failed (repo variable `PROD_URL`, Railway `RAILWAY_HEALTH_URL`, Vercel cron).

## Verify

- `curl -fsS https://<prod>/api/health` returns `200 {"ok":true}` within 1 s.
- `/spread` shows live counters; a test claim on a fresh demo link works.
- The next `sweep` run appears in `cron.job_run_details`.

## Log it

Add a row to [`ops-log.md`](./ops-log.md): the pause, the restore time, and any plan change.
