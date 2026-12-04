-- 0009: pg_cron schedules (§16.3 step 6). Secrets live in Supabase Vault, never inline:
--   select vault.create_secret('https://<site>/api/cron/sweep', 'sweep_url');
--   select vault.create_secret('<CRON_SECRET>', 'cron_secret');
-- (scripts/setup-cron.sql documents this per environment.) Without both secrets the sweep job is a no-op.

create function public.cron_call_sweep() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'sweep_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url := v_url,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
end $$;
revoke all on function public.cron_call_sweep() from public, anon, authenticated;

-- stats-reconcile: recompute every counter from raw rows and keep a drift log (a guard for trigger bugs)
create table public.stats_drift_log (
  id    bigserial primary key,
  at    timestamptz not null default now(),
  diff  jsonb not null
);
alter table public.stats_drift_log enable row level security;

create function public.cron_stats_reconcile() returns void
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  r := public.recompute_stats();
  if (r->>'drift')::boolean then
    insert into public.stats_drift_log (diff) values (r);
  end if;
end $$;
revoke all on function public.cron_stats_reconcile() from public, anon, authenticated;

select cron.schedule('sweep', '*/5 * * * *', $$select public.cron_call_sweep()$$);
select cron.schedule('stats-reconcile', '7 * * * *', $$select public.cron_stats_reconcile()$$);
