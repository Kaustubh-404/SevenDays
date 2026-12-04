-- Per environment, once (Supabase SQL editor, as postgres). Stores the sweep URL and CRON_SECRET in Vault so the
-- pg_cron job `sweep` (0009_cron.sql) can call POST /api/cron/sweep every 5 minutes. Replace the placeholders.
select vault.create_secret('https://<your-site>/api/cron/sweep', 'sweep_url');
select vault.create_secret('<CRON_SECRET value>', 'cron_secret');
-- Rotate later with: select vault.update_secret((select id from vault.secrets where name = 'cron_secret'), '<new>');
-- Check runs: select * from cron.job_run_details order by start_time desc limit 20;
