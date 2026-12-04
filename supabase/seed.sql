-- Demo partition (§12.12, §24.3). Everything here has is_demo = true (or is the tombstone) and is excluded from
-- every count (P-STATS-b). All names are fictional. The multi-use demo invite itself is created from
-- DEMO_INVITE_TOKEN by `pnpm seed:demo` (or lazily by POST /api/curse/demo), so the raw token never lives in SQL.

-- Players
insert into public.players (id, is_demo, is_bot, is_tombstone, age_ok) values
  ('00000000-0000-4000-8000-0000000000d0', false, false, true,  false),  -- tombstone (inherits nodes on Delete my Haunt)
  ('00000000-0000-4000-8000-0000000000d1', true,  true,  false, true),   -- Kavya (DEMO GHOST · bot)
  ('00000000-0000-4000-8000-0000000000d2', true,  false, false, true),   -- Arjun (demo)
  ('00000000-0000-4000-8000-0000000000d3', true,  false, false, true),   -- Meera (demo)
  ('00000000-0000-4000-8000-0000000000d4', true,  false, false, true),   -- Sam (demo)
  ('00000000-0000-4000-8000-0000000000d5', true,  false, false, true)    -- Rohan (demo)
on conflict (id) do nothing;

-- Profiles (costumes only; no photos of real people)
insert into public.profiles (player_id, handle, display_name, epitaph, costume_id, tz, is_demo) values
  ('00000000-0000-4000-8000-0000000000d1', 'kavya_demo', 'Kavya', 'Here lies… someone who still has your hoodie', 'diya_spirit', 'Asia/Kolkata', true),
  ('00000000-0000-4000-8000-0000000000d2', 'arjun_demo', 'Arjun', 'Rewound 3 friendships this week', 'pumpkin', 'Asia/Kolkata', true),
  ('00000000-0000-4000-8000-0000000000d3', 'meera_demo', 'Meera', 'Here lies my sleep schedule.', 'black_cat', 'Asia/Kolkata', true),
  ('00000000-0000-4000-8000-0000000000d4', 'sam_demo',   'Sam',   'Ohio snow survivor', 'vhs_head', 'America/New_York', true),
  ('00000000-0000-4000-8000-0000000000d5', 'rohan_demo', 'Rohan', '2 a.m. Maggi specialist', 'zombie', 'Asia/Kolkata', true)
on conflict (player_id) do nothing;

-- Demo bonds (lo < hi by uuid order): Kavya↔Arjun lit 92, Kavya↔Meera flickering 55, Kavya↔Sam embers 22 at seed time
insert into public.bonds (id, player_lo, player_hi, requested_by, status, origin, stored_flame, last_event_at,
                          last_band_notified, formed_at, is_demo) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2',
   '00000000-0000-4000-8000-0000000000d2', 'active', 'ghost_link', 92, now(), 'lit', now() - interval '20 days', true),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d3',
   '00000000-0000-4000-8000-0000000000d1', 'active', 'handle_request', 55, now(), 'flickering', now() - interval '40 days', true),
  ('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d4',
   '00000000-0000-4000-8000-0000000000d4', 'active', 'haunt_invite', 57, now() - interval '9 days', 'flickering', now() - interval '60 days', true)
on conflict (id) do nothing;

-- Demo Spread reel: 1 root + 14 nodes, depth 4, 3 ghost-born edges (§24.3). Owned by demo players; none active.
do $$
declare
  k uuid := '00000000-0000-4000-8000-0000000000d1';
  a uuid := '00000000-0000-4000-8000-0000000000d2';
  m uuid := '00000000-0000-4000-8000-0000000000d3';
  s uuid := '00000000-0000-4000-8000-0000000000d4';
  r uuid := '00000000-0000-4000-8000-0000000000d5';
  t0 timestamptz := now() - interval '3 days';
  root uuid := 'de000000-0000-4000-8000-000000000000';
  ids uuid[] := array[
    'de010000-0000-4000-8000-000000000000','de020000-0000-4000-8000-000000000000','de030000-0000-4000-8000-000000000000',
    'de040000-0000-4000-8000-000000000000','de050000-0000-4000-8000-000000000000','de060000-0000-4000-8000-000000000000',
    'de070000-0000-4000-8000-000000000000','de080000-0000-4000-8000-000000000000','de090000-0000-4000-8000-000000000000',
    'de0a0000-0000-4000-8000-000000000000','de0b0000-0000-4000-8000-000000000000','de0c0000-0000-4000-8000-000000000000',
    'de0d0000-0000-4000-8000-000000000000','de0e0000-0000-4000-8000-000000000000']::uuid[];
  -- parent index (0 = root), edge, owner, state
  parents int[] := array[0,0,1,1,2,3,3,4,5,6,8,9,9,9];
  edges text[] := array['pass','pass','pass','ghost','pass','pass','ghost','pass','pass','pass','pass','ghost','pass','pass'];
  owners uuid[] := array[a, m, s, r, a, m, s, r, a, m, s, r, a, m];
  states text[] := array['lifted','lifted','lifted','lifted','lifted','lapsed','lifted','lifted','lifted','lapsed','lifted','lifted','lifted','lapsed'];
  i int;
  pid uuid;
begin
  if exists (select 1 from public.nodes where id = root) then return; end if;
  insert into public.nodes (id, player_id, parent_id, root_id, edge, depth, path, state, cursed_at, deadline_at,
                            warmed_at, summoned_at, reached_out_at, lifted_at, passes_used, is_demo, created_at)
  values (root, k, null, root, 'root', 0, 'x', 'lifted', t0, t0 + interval '7 days', t0, t0, t0 + interval '5 minutes',
          t0 + interval '5 minutes', 1, true, t0);
  for i in 1..14 loop
    pid := case when parents[i] = 0 then root else ids[parents[i]] end;
    insert into public.nodes (id, player_id, parent_id, root_id, edge, depth, path, state, cursed_at, deadline_at,
                              warmed_at, summoned_at, reached_out_at, lifted_at, lapsed_at, passes_used, is_demo, created_at)
    values (ids[i], owners[i], pid, root, edges[i]::public.node_edge, 0, 'x', states[i]::public.node_state,
            t0 + make_interval(hours => i * 4), t0 + make_interval(hours => i * 4) + interval '7 days',
            t0 + make_interval(hours => i * 4, mins => 3), t0 + make_interval(hours => i * 4, mins => 5),
            case when states[i] = 'lifted' then t0 + make_interval(hours => i * 4, mins => 9) end,
            case when states[i] = 'lifted' then t0 + make_interval(hours => i * 4, mins => 9) end,
            case when states[i] = 'lapsed' then t0 + make_interval(hours => i * 4) + interval '7 days' end,
            1, true, t0 + make_interval(hours => i * 4));
  end loop;
  -- green (verified reply) candles on three demo nodes
  insert into public.ghost_links (token_hash, node_id, verified_at, response, expires_at)
  select extensions.digest('demo-ghost-link-' || g::text, 'sha256'), g, now() - interval '1 day', 'heart',
         now() + interval '1 year'
  from unnest(array[root, ids[1], ids[4]]) as g;
end $$;

-- Demo rooms: one finished Coffin Drop (Kavya won), one finished Since We Last Spoke (summary only)
insert into public.rooms (id, kind, mode, status, bond_id, created_by, invite_token_hash, e2e, state, version, winner_seat,
                          finished_at, is_demo, expires_at) values
  ('00000000-0000-4000-8000-0000000000a1', 'coffin_drop', 'alternating_turns', 'finished',
   '00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000d1',
   extensions.digest('demo-room-coffin', 'sha256'), false,
   '{"summary":{"kind":"coffin_drop","status":"finished","winnerSeat":0}}', 21, 0, now() - interval '1 day', true,
   now() + interval '6 days'),
  ('00000000-0000-4000-8000-0000000000a2', 'since_we_last_spoke', 'sealed_rounds', 'finished',
   '00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000d1',
   extensions.digest('demo-room-swls', 'sha256'), true,
   '{"summary":{"kind":"since_we_last_spoke","status":"finished","scores":[1,1]}}', 6, null, now() - interval '2 days', true,
   now() + interval '5 days')
on conflict (id) do nothing;
insert into public.room_members (room_id, seat, player_id) values
  ('00000000-0000-4000-8000-0000000000a1', 0, '00000000-0000-4000-8000-0000000000d1'),
  ('00000000-0000-4000-8000-0000000000a1', 1, '00000000-0000-4000-8000-0000000000d2'),
  ('00000000-0000-4000-8000-0000000000a2', 0, '00000000-0000-4000-8000-0000000000d1'),
  ('00000000-0000-4000-8000-0000000000a2', 1, '00000000-0000-4000-8000-0000000000d3')
on conflict do nothing;

-- Demo summon: Kavya → Arjun "Video call Sunday", 3 options, one voted yes by both, still open
do $$
declare sid uuid := '00000000-0000-4000-8000-0000000000c1'; o2 uuid := '00000000-0000-4000-8000-0000000000c3';
begin
  if exists (select 1 from public.summons where id = sid) then return; end if;
  insert into public.summons (id, creator_id, creator_tz, kind, title, token_hash, next_rise_at, is_demo)
  values (sid, '00000000-0000-4000-8000-0000000000d1', 'Asia/Kolkata', 'call', 'Video call Sunday',
          extensions.digest('demo-summon', 'sha256'), now() + interval '6 days', true);
  insert into public.summon_members (summon_id, player_id, is_creator) values
    (sid, '00000000-0000-4000-8000-0000000000d1', true), (sid, '00000000-0000-4000-8000-0000000000d2', false);
  insert into public.summon_options (id, summon_id, starts_at, duration_min) values
    ('00000000-0000-4000-8000-0000000000c2', sid, date_trunc('day', now()) + interval '4 days 13 hours 30 minutes', 30),
    (o2, sid, date_trunc('day', now()) + interval '5 days 5 hours 30 minutes', 30),
    ('00000000-0000-4000-8000-0000000000c4', sid, date_trunc('day', now()) + interval '5 days 14 hours 30 minutes', 30);
  insert into public.summon_votes (option_id, voter_id, value) values
    (o2, '00000000-0000-4000-8000-0000000000d1', 'yes'),
    ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000d1', 'maybe');
end $$;
