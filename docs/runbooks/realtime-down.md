# Runbook: Realtime down

**Owner:** A · **Spec:** §7.2, §12.10, §16.8, FR-SPREAD-008

## Symptoms

- The Spread stops animating new nodes; the banner "Live feed lost — refreshing every few seconds" shows.
- Game moves or whispers arrive only after a refresh.

## What keeps working

The clients' polling fallback: `/api/stats` every 15 s and `/api/chain?since=` (every 5–30 s, per screen) keep The Spread and the counters correct. Rooms and the inbox refetch on focus and after each POST. Nothing is lost; it is just less live.

## Checks

1. Supabase status page (Realtime).
2. Supabase dashboard → Realtime → concurrent connections. The Free limit is **200** connections, 2M messages a month, 100 messages a second and 20 presence messages a second. A TV-mode screen or a seeding event can push it.
3. Are the private-channel RLS policies on `realtime.messages` still in place (`room:<uuid>`, `user:<uuid>`)? A migration may have dropped them.
4. Is `trg_stats_broadcast` / `trg_nodes_stats` raising errors in the Postgres logs?

## Steps

1. If it's a provider incident: wait; polling covers it.
2. If it's the connection limit: close stray TV-mode tabs; confirm clients close sockets on `visibilitychange → hidden`; consider Pro if it recurs (log the decision).
3. If policies or triggers are broken: Dev A fixes them in a migration PR (never by hand on `sd-prod` without a PR).

## Verify

- A new claim on a test link appears on `/spread` within 2 s; the "Live feed lost" banner clears.

## Log it

Add a row to [`ops-log.md`](./ops-log.md) if anything was changed.
