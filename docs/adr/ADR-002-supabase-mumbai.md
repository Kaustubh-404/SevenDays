# ADR-002: Supabase (Mumbai) for data, auth, Realtime, Storage and cron

- **Status:** Accepted, 2026-12-02
- **Owner:** A
- **Spec:** §4.5 D1 and D15, §10.3, §12, §16.3, §16.5

## Context

We need SQL for a tree (the curse forest), anonymous sign-in with an upgrade path, presence and broadcast for live views and games, private object storage for Polaroids, scheduled jobs (lapse sweeps, summon rises) and row-level security. Most users are in India; the rest in the US. The running budget is about $0–20 a month.

## Decision

- Use **Supabase** in **`ap-south-1` (Mumbai)**: Postgres with `ltree`, `citext`, `pgcrypto`, `pg_cron`, `pg_net`; anonymous auth; Realtime with private channels; Storage; RLS on every table.
- Two projects on the **Free** plan: `sd-dev` and `sd-prod`.
- Every client write goes through `/api/*` with the service-role key (server-only). Clients have **no** insert/update/delete policies.
- The database is the 5-minute scheduler (`pg_cron` + `pg_net` → `/api/cron/sweep`), because Vercel Hobby crons run at most daily.
- Keep the free projects awake with a **triple keep-alive**: Vercel daily cron, GitHub Actions twice daily (`keepalive.yml`), Railway cron every 6 hours (`railway/keepalive`).
- Upgrade `sd-prod` to Pro ($25/month) only when a pause or a limit actually bites, or before commercial launch.

## Consequences

- One vendor covers data, auth, Realtime, storage and cron; RLS keeps The Haunt bonds-only even if a client reads tables directly.
- Free-tier limits shape the design: 200 concurrent Realtime connections, 20 presence messages per second (presence is tracked once on join, never per move), 30 anonymous sign-ins per hour per IP by default (raised to 300/h on Day 1).
- Free projects pause after 7 days of low activity and have no point-in-time recovery. Mitigations: keep-alive, a manual encrypted `pg_dump` before each production migration, runbook `supabase-paused.md`.
- Only Dev A pushes migrations.
