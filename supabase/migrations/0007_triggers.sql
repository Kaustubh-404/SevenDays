-- 0007: functions, triggers and service-role RPCs (§12.7). Constraints and triggers are the second safety net
-- behind the shared TypeScript reducers.

------------------------------------------------------------------------------------------------------------------
-- Helpers
------------------------------------------------------------------------------------------------------------------
create function public.node_label(p uuid) returns text
language sql immutable as $$ select replace(p::text, '-', '') $$;

-- 10-char base62 Spread id (spec-decisions #9). Twin of packages/chain-core spreadId():
-- first 15 hex digits of the uuid (no hyphens) as an integer, shifted right by 1 (59 bits), base62
-- '0-9A-Za-z', most-significant digit first, left-padded with '0' to 10 chars.
create function public.spread_id(p uuid) returns text
language plpgsql immutable strict as $$
declare
  alphabet constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  n bigint;
  r text := '';
  i int;
begin
  n := (('x' || lpad(substr(replace(p::text, '-', ''), 1, 15), 16, '0'))::bit(64)::bigint) >> 1;
  for i in 1..10 loop
    r := substr(alphabet, (n % 62)::int + 1, 1) || r;
    n := n / 62;
  end loop;
  return r;
end $$;

create function public.candle_flame(stored numeric, last_at timestamptz, at_now timestamptz) returns numeric
language sql immutable as $$
  select greatest(0::numeric, least(100::numeric,
    stored - 5 * greatest(0::numeric, (extract(epoch from (at_now - last_at)) / 86400.0) - 2)))
$$;

create function public.candle_state_of(flame numeric) returns public.candle_state
language sql immutable as $$
  select case when flame >= 70 then 'lit'::public.candle_state
              when flame >= 40 then 'flickering'::public.candle_state
              when flame >= 10 then 'embers'::public.candle_state
              else 'ghosting'::public.candle_state end
$$;

create function public.utc_day_start(t timestamptz) returns timestamptz
language sql immutable as $$ select date_trunc('day', t at time zone 'UTC') at time zone 'UTC' $$;

-- Membership helpers (security definer so RLS policies stay short and non-recursive; §12.9)
create function public.are_bonded(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bonds
                 where player_lo = least(a, b) and player_hi = greatest(a, b) and status = 'active')
$$;
create function public.is_blocked_either(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks
                 where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a))
$$;
create function public.is_bond_member(bond uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bonds where id = bond and auth.uid() in (player_lo, player_hi))
$$;
create function public.is_room_member(room uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.room_members where room_id = room and player_id = auth.uid())
$$;
create function public.is_summon_member(summon uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.summon_members where summon_id = summon and player_id = auth.uid())
$$;
create function public.can_see_polaroid(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.polaroids x
    where x.id = p and x.deleted_at is null
      and (x.author_id = auth.uid()
           or (x.hidden_at is null and public.are_bonded(auth.uid(), x.author_id)
               and not public.is_blocked_either(auth.uid(), x.author_id)))
  )
$$;

------------------------------------------------------------------------------------------------------------------
-- Nodes: path/depth/root (P-CORE-a/b at the DB level) and updated_at
------------------------------------------------------------------------------------------------------------------
create function public.trg_nodes_path() returns trigger
language plpgsql set search_path = public, extensions as $$
declare par record;
begin
  if new.parent_id is null then
    new.depth := 0;
    new.root_id := new.id;
    new.path := text2ltree(public.node_label(new.id));
  else
    select id, depth, path, root_id into par from public.nodes where id = new.parent_id;
    if not found then raise exception 'parent not found' using errcode = 'foreign_key_violation'; end if;
    new.depth := par.depth + 1;
    new.root_id := par.root_id;
    new.path := par.path || text2ltree(public.node_label(new.id));
  end if;
  return new;
end $$;
create trigger trg_nodes_path before insert on public.nodes
  for each row execute function public.trg_nodes_path();

create function public.trg_touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create trigger trg_nodes_touch before update on public.nodes
  for each row execute function public.trg_touch_updated_at();

------------------------------------------------------------------------------------------------------------------
-- Stats (§7.4). Statement-level recompute of the affected counters: always equal to the definitions (P-STATS-a),
-- skipping is_demo rows and is_bot players. `stats-reconcile` (hourly cron) recomputes everything.
------------------------------------------------------------------------------------------------------------------
create function public.stats_refresh_curse() returns void
language plpgsql security definer set search_path = public as $$
begin
  with real_nodes as (
    select n.* from public.nodes n join public.players p on p.id = n.player_id
    where not n.is_demo and not p.is_bot
  ), gl as (
    select g.node_id,
           bool_or(g.verified_at is not null) as v,
           bool_or(g.response in ('heart','joined')) as rv
    from public.ghost_links g join real_nodes rn on rn.id = g.node_id group by g.node_id
  )
  update public.stats set
    cursed           = (select count(*) from real_nodes),
    reached_out      = (select count(*) from real_nodes where reached_out_at is not null),
    lifted           = (select count(*) from real_nodes where lifted_at is not null),
    ghosts_joined    = (select count(*) from real_nodes where edge = 'ghost'),
    max_depth        = coalesce((select max(depth) from real_nodes), 0),
    verified         = (select count(*) from gl where v),
    replies_verified = (select count(*) from gl where rv),
    replies_self     = (select count(*) from real_nodes rn
                        where rn.ghost_replied = 'yes'
                          and not exists (select 1 from gl where gl.node_id = rn.id and gl.rv)),
    passed           = (select count(*) from public.invites i join real_nodes rn on rn.id = i.from_node_id
                        where i.kind = 'pass' and i.status = 'claimed'),
    cities           = (select count(*) from (select city from public.players
                        where city_opt_in and city is not null and not is_demo and not is_bot
                        group by city having count(*) >= 3) c),
    updated_at       = now()
  where id = 1;
end $$;

create function public.stats_refresh_bonds() returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.stats set
    bonds = (select count(*) from public.bonds b
             join public.players a on a.id = b.player_lo join public.players c on c.id = b.player_hi
             where b.status = 'active' and not b.is_demo and not a.is_bot and not c.is_bot),
    updated_at = now()
  where id = 1;
end $$;

create function public.stats_refresh_games() returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.stats set
    games_finished = (select count(*) from public.rooms r
                      where r.status = 'finished' and not r.is_demo
                        and (select count(*) from public.room_members m join public.players p on p.id = m.player_id
                             where m.room_id = r.id and not p.is_bot and not p.is_demo) = 2),
    updated_at = now()
  where id = 1;
end $$;

create function public.recompute_stats() returns jsonb
language plpgsql security definer set search_path = public as $$
declare before_row jsonb; after_row jsonb;
begin
  select to_jsonb(s) - 'updated_at' - 'last_broadcast_at' into before_row from public.stats s where id = 1;
  perform public.stats_refresh_curse();
  perform public.stats_refresh_bonds();
  perform public.stats_refresh_games();
  select to_jsonb(s) - 'updated_at' - 'last_broadcast_at' into after_row from public.stats s where id = 1;
  return jsonb_build_object('drift', before_row <> after_row, 'before', before_row, 'after', after_row);
end $$;

create function public.trg_stats_curse() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.stats_refresh_curse(); return null; end $$;
create function public.trg_stats_bonds() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.stats_refresh_bonds(); return null; end $$;
create function public.trg_stats_games() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform public.stats_refresh_games(); return null; end $$;

create trigger trg_nodes_stats after insert or update or delete on public.nodes
  for each statement execute function public.trg_stats_curse();
create trigger trg_invites_stats after insert or update on public.invites
  for each statement execute function public.trg_stats_curse();
create trigger trg_ghost_links_stats after insert or update on public.ghost_links
  for each statement execute function public.trg_stats_curse();
create trigger trg_bonds_stats after insert or update or delete on public.bonds
  for each statement execute function public.trg_stats_bonds();
create trigger trg_rooms_stats after insert or update on public.rooms
  for each statement execute function public.trg_stats_games();

-- Throttled stats broadcast on the public `spread` topic (≤ 1/s; spec-decisions #17)
create function public.trg_stats_broadcast() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.last_broadcast_at > now() - interval '1 second' then return null; end if;
  update public.stats set last_broadcast_at = now() where id = 1;
  perform realtime.send(to_jsonb(new) - 'last_broadcast_at' - 'id', 'stats', 'spread', false);
  return null;
end $$;
create trigger trg_stats_broadcast after update on public.stats
  for each row when (old.last_broadcast_at is not distinct from new.last_broadcast_at)
  execute function public.trg_stats_broadcast();

------------------------------------------------------------------------------------------------------------------
-- Spread realtime (§7.2): node_added / node_updated, anonymised projection only (never player_id)
------------------------------------------------------------------------------------------------------------------
create function public.node_reply_level(n public.nodes) returns int
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public.ghost_links g where g.node_id = n.id and g.response in ('heart','joined')) then 2
    when n.ghost_replied = 'yes' then 1 else 0 end
$$;
create function public.node_verified(n public.nodes) returns int
language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from public.ghost_links g where g.node_id = n.id and g.verified_at is not null)
              then 1 else 0 end
$$;
create function public.state_code(s public.node_state) returns text
language sql immutable as $$
  select case s when 'received' then 'r' when 'warmed' then 'w' when 'summoned' then 'm' when 'lifted' then 'l'
                when 'lapsed' then 'x' when 'rewound' then 'rw' else 'b' end
$$;
create function public.edge_code(e public.node_edge) returns text
language sql immutable as $$
  select case e when 'root' then 'o' when 'pass' then 'p' when 'ghost' then 'g' else 'd' end
$$;

create function public.trg_nodes_broadcast() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform realtime.send(jsonb_build_object(
      'id', public.spread_id(new.id),
      'p', case when new.parent_id is null then null else public.spread_id(new.parent_id) end,
      'd', new.depth, 's', public.state_code(new.state), 'e', public.edge_code(new.edge),
      't', floor(extract(epoch from new.created_at))::bigint,
      'lt', case when new.lifted_at is null then null else floor(extract(epoch from new.lifted_at))::bigint end,
      'rp', 0, 'v', 0, 'demo', case when new.is_demo then 1 else 0 end), 'node_added', 'spread', false);
  elsif new.state is distinct from old.state or new.lifted_at is distinct from old.lifted_at
        or new.ghost_replied is distinct from old.ghost_replied
        or new.ghost_verified_at is distinct from old.ghost_verified_at then
    perform realtime.send(jsonb_build_object(
      'id', public.spread_id(new.id), 's', public.state_code(new.state),
      'lt', case when new.lifted_at is null then null else floor(extract(epoch from new.lifted_at))::bigint end,
      'rp', public.node_reply_level(new), 'v', public.node_verified(new)), 'node_updated', 'spread', false);
  end if;
  return null;
end $$;
create trigger trg_nodes_broadcast after insert or update on public.nodes
  for each row execute function public.trg_nodes_broadcast();

-- A ghost-link change (verify / heart / join) changes the sender node's rp/v: mirror it on the node.
create function public.trg_ghost_links_node_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.verified_at is not null and (old.verified_at is null or new.response is distinct from old.response) then
    update public.nodes set ghost_verified_at = coalesce(ghost_verified_at, new.verified_at),
                            updated_at = now()
    where id = new.node_id;
    -- force a node_updated broadcast even if ghost_verified_at was already set (heart/joined after verify)
    perform realtime.send(jsonb_build_object(
      'id', public.spread_id(n.id), 's', public.state_code(n.state),
      'lt', case when n.lifted_at is null then null else floor(extract(epoch from n.lifted_at))::bigint end,
      'rp', public.node_reply_level(n), 'v', public.node_verified(n)), 'node_updated', 'spread', false)
    from public.nodes n where n.id = new.node_id;
  end if;
  return null;
end $$;
create trigger trg_ghost_links_node_sync after update on public.ghost_links
  for each row execute function public.trg_ghost_links_node_sync();

------------------------------------------------------------------------------------------------------------------
-- Invites: at most 3 pass invites per node; nodes.passes_used mirrors the count
------------------------------------------------------------------------------------------------------------------
create function public.trg_invites_pass_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'pass' then
    perform 1 from public.nodes where id = new.from_node_id for update;
    if (select count(*) from public.invites where from_node_id = new.from_node_id and kind = 'pass') >= 3 then
      raise exception 'pass_limit' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
create trigger trg_invites_pass_limit before insert on public.invites
  for each row execute function public.trg_invites_pass_limit();

create function public.trg_invites_sync_passes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'pass' then
    update public.nodes set passes_used =
      (select count(*) from public.invites where from_node_id = new.from_node_id and kind = 'pass')
    where id = new.from_node_id;
  end if;
  return null;
end $$;
create trigger trg_invites_sync_passes after insert on public.invites
  for each row execute function public.trg_invites_sync_passes();

------------------------------------------------------------------------------------------------------------------
-- Whispers: broadcast on the private user topic
------------------------------------------------------------------------------------------------------------------
create function public.trg_whispers_broadcast() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform realtime.send(jsonb_build_object('id', new.id, 'kind', new.kind), 'whisper_new',
                        'user:' || new.recipient_id::text, true);
  return null;
end $$;
create trigger trg_whispers_broadcast after insert on public.whispers
  for each row execute function public.trg_whispers_broadcast();

-- Insert a whisper with dedupe (FR-WHISPER-002). Returns the id, or null when deduplicated.
create function public.add_whisper(p_recipient uuid, p_kind public.whisper_kind, p_actor uuid, p_ref uuid,
                                   p_payload jsonb, p_bucket text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into public.whispers (recipient_id, kind, actor_id, ref_id, payload, dedupe_bucket)
  values (p_recipient, p_kind, p_actor, p_ref, coalesce(p_payload, '{}'::jsonb), coalesce(p_bucket, ''))
  on conflict do nothing returning id into v_id;
  return v_id;
end $$;

------------------------------------------------------------------------------------------------------------------
-- Candle relights (§8.6 relight table; P-CANDLE-d/e). Mirrors packages/haunt-core applyBondEvent exactly.
------------------------------------------------------------------------------------------------------------------
create function public.trg_bond_event_relight() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_delta int;
  v_cap int;
  v_count int;
  b record;
  v_new numeric;
begin
  v_delta := case new.kind when 'formed' then 100 when 'game_move' then 10 when 'game_finished' then 25
                           when 'polaroid_tag' then 15 when 'reaction' then 5 when 'summon_vote' then 10
                           when 'summon_confirmed' then 40 when 'relight' then 15 end;
  v_cap := case new.kind when 'game_move' then 1 when 'reaction' then 3 when 'relight' then 1 else null end;

  select * into b from public.bonds where id = new.bond_id for update;
  if not found then return null; end if;

  if exists (select 1 from public.bond_events
             where bond_id = new.bond_id and kind = new.kind and source_id = new.source_id) then
    new.delta_applied := 0;
    return new;
  end if;
  if v_cap is not null then
    select count(*) into v_count from public.bond_events
    where bond_id = new.bond_id and kind = new.kind and delta_applied > 0
      and at >= public.utc_day_start(new.at) and at < public.utc_day_start(new.at) + interval '1 day';
    if v_count >= v_cap then
      new.delta_applied := 0;
      return new;
    end if;
  end if;
  if b.status <> 'active' and new.kind <> 'formed' then
    new.delta_applied := 0;
    return new;
  end if;

  if new.kind = 'formed' then
    v_new := 100;
  else
    v_new := least(100::numeric, public.candle_flame(b.stored_flame, b.last_event_at, new.at) + v_delta);
  end if;
  new.delta_applied := v_delta;
  update public.bonds set
    stored_flame = v_new,
    last_event_at = new.at,
    last_band_notified = case when public.candle_state_of(v_new) = 'lit' then 'lit'::public.candle_state
                              else last_band_notified end
  where id = new.bond_id;
  return new;
end $$;
create trigger trg_bond_event_relight before insert on public.bond_events
  for each row execute function public.trg_bond_event_relight();

------------------------------------------------------------------------------------------------------------------
-- FR-BOND-007: activate pending auto_accept bonds when the awaited side claims a Haunt
------------------------------------------------------------------------------------------------------------------
create function public.trg_bonds_activate_auto_accept() returns trigger
language plpgsql security definer set search_path = public as $$
declare b record;
begin
  for b in select * from public.bonds
           where status = 'pending' and auto_accept
             and (player_lo = new.player_id or player_hi = new.player_id)
             and requested_by <> new.player_id
             and not public.is_blocked_either(player_lo, player_hi)
  loop
    update public.bonds set status = 'active', formed_at = now(), last_event_at = now(), stored_flame = 100,
                            last_band_notified = 'lit'
    where id = b.id;
    insert into public.bond_events (bond_id, actor_id, kind, source_id, at)
    values (b.id, new.player_id, 'formed', b.id::text, now());
    perform public.add_whisper(b.player_lo, 'bond_formed', b.player_hi, b.id, '{}'::jsonb, b.id::text);
    perform public.add_whisper(b.player_hi, 'bond_formed', b.player_lo, b.id, '{}'::jsonb, b.id::text);
    insert into public.events (type, player_id) values ('bond_formed', new.player_id);
  end loop;
  return null;
end $$;
create trigger trg_bonds_activate_auto_accept after insert on public.profiles
  for each row execute function public.trg_bonds_activate_auto_accept();

------------------------------------------------------------------------------------------------------------------
-- Blocks cascade (§8.10, FR-SAFE-004). The blocked person is never told.
------------------------------------------------------------------------------------------------------------------
create function public.trg_blocks_cascade() returns trigger
language plpgsql security definer set search_path = public as $$
declare a uuid := new.blocker_id; b uuid := new.blocked_id; s record;
begin
  update public.bonds set status = 'ended', ended_at = now(), ended_by = a, ended_reason = 'blocked', auto_accept = false
  where player_lo = least(a, b) and player_hi = greatest(a, b) and status in ('pending','active');

  for s in select sm.summon_id, su.creator_id from public.summon_members sm
           join public.summons su on su.id = sm.summon_id
           where su.status = 'open'
             and ((su.creator_id = a and sm.player_id = b) or (su.creator_id = b and sm.player_id = a))
  loop
    delete from public.summon_votes v using public.summon_options o
      where v.option_id = o.id and o.summon_id = s.summon_id and v.voter_id in (a, b) and v.voter_id <> s.creator_id;
    delete from public.summon_members
      where summon_id = s.summon_id and player_id in (a, b) and player_id <> s.creator_id;
    if (select count(*) from public.summon_members where summon_id = s.summon_id) <= 1 then
      update public.summons set status = 'cancelled', cancelled_at = now() where id = s.summon_id and status = 'open';
    end if;
  end loop;

  update public.rooms r set status = 'abandoned', updated_at = now(), version = version + 1
  where r.status in ('waiting','active')
    and exists (select 1 from public.room_members m where m.room_id = r.id and m.player_id = a)
    and exists (select 1 from public.room_members m where m.room_id = r.id and m.player_id = b);
  return null;
end $$;
create trigger trg_blocks_cascade after insert on public.blocks
  for each row execute function public.trg_blocks_cascade();

------------------------------------------------------------------------------------------------------------------
-- Report thresholds (§8.10): Polaroid auto-hide at 3; profile hidden from search at 3
------------------------------------------------------------------------------------------------------------------
create function public.trg_reports_thresholds() returns trigger
language plpgsql security definer set search_path = public as $$
declare c int;
begin
  select count(distinct reporter_id) into c from public.reports
  where target_type = new.target_type and target_id = new.target_id and status = 'open';
  if new.target_type = 'polaroid' then
    update public.polaroids set report_count = c,
      hidden_at = case when c >= 3 and hidden_at is null then now() else hidden_at end,
      hidden_reason = case when c >= 3 and hidden_at is null then 'auto:3_reports' else hidden_reason end
    where id = new.target_id;
  elsif new.target_type = 'profile' and c >= 3 then
    update public.profiles set search_hidden_at = coalesce(search_hidden_at, now()) where player_id = new.target_id;
  end if;
  return null;
end $$;
create trigger trg_reports_thresholds after insert on public.reports
  for each row execute function public.trg_reports_thresholds();

------------------------------------------------------------------------------------------------------------------
-- Polaroid tags: ≤ 5 per Polaroid, each an active bond of the author (P-BOND-h)
------------------------------------------------------------------------------------------------------------------
create function public.trg_polaroid_tags_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_author uuid;
begin
  select author_id into v_author from public.polaroids where id = new.polaroid_id;
  if (select count(*) from public.polaroid_tags where polaroid_id = new.polaroid_id) >= 5 then
    raise exception 'too_many_tags' using errcode = 'check_violation';
  end if;
  if not public.are_bonded(v_author, new.tagged_id) or public.is_blocked_either(v_author, new.tagged_id) then
    raise exception 'not_bonded' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger trg_polaroid_tags_check before insert on public.polaroid_tags
  for each row execute function public.trg_polaroid_tags_check();

------------------------------------------------------------------------------------------------------------------
-- Summons guards
------------------------------------------------------------------------------------------------------------------
create function public.trg_summon_votes_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare o record;
begin
  select so.starts_at, s.status, s.id as summon_id into o
  from public.summon_options so join public.summons s on s.id = so.summon_id where so.id = new.option_id;
  if not exists (select 1 from public.summon_members where summon_id = o.summon_id and player_id = new.voter_id) then
    raise exception 'forbidden' using errcode = 'check_violation';
  end if;
  if o.status = 'expired' then raise exception 'summon_expired' using errcode = 'check_violation'; end if;
  if o.status <> 'open' then raise exception 'already_confirmed' using errcode = 'check_violation'; end if;
  if o.starts_at <= now() then raise exception 'option_past' using errcode = 'check_violation'; end if;
  return new;
end $$;
create trigger trg_summon_votes_check before insert or update on public.summon_votes
  for each row execute function public.trg_summon_votes_check();

create function public.trg_summon_limits() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_table_name = 'summon_options' then
    if (select count(*) from public.summon_options where summon_id = new.summon_id) > 4 then
      raise exception 'too_many_options' using errcode = 'check_violation';
    end if;
  else
    if (select count(*) from public.summon_members where summon_id = new.summon_id) > 6 then
      raise exception 'too_many_invitees' using errcode = 'check_violation';
    end if;
  end if;
  return null;
end $$;
create trigger trg_summon_options_limit after insert on public.summon_options
  for each row execute function public.trg_summon_limits();
create trigger trg_summon_members_limit after insert on public.summon_members
  for each row execute function public.trg_summon_limits();

------------------------------------------------------------------------------------------------------------------
-- Rooms: state_changed broadcast on the private room topic (content-free; clients refetch their projection)
------------------------------------------------------------------------------------------------------------------
create function public.trg_rooms_broadcast() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.version is distinct from old.version or new.status is distinct from old.status then
    perform realtime.send(jsonb_build_object('roomId', new.id, 'version', new.version, 'status', new.status,
                                             'turnSeat', new.turn_seat),
                          'state_changed', 'room:' || new.id::text, true);
  end if;
  return null;
end $$;
create trigger trg_rooms_broadcast after update on public.rooms
  for each row execute function public.trg_rooms_broadcast();

------------------------------------------------------------------------------------------------------------------
-- Service-role RPCs
------------------------------------------------------------------------------------------------------------------
create function public.rate_limit_hit(p_key text, p_window_s int, p_lim int)
returns table (allowed boolean, remaining int, reset_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_s) * p_window_s);
  v_count int;
begin
  insert into public.rate_limits as rl (key, window_start, count) values (p_key, v_start, 1)
  on conflict (key, window_start) do update set count = rl.count + 1
  returning rl.count into v_count;
  return query select v_count <= p_lim, greatest(p_lim - v_count, 0), v_start + make_interval(secs => p_window_s);
end $$;

-- The atomic claim (§10.5.1 step 5). The route has already run the pure guards (inviteRules + nodeReducer);
-- this re-checks what can race: invite still open, one active curse per player.
create function public.claim_invite(p_token_hash bytea, p_claimer uuid, p_now timestamptz,
                                    p_client_event_id uuid, p_city text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  inv public.invites;
  v_node public.nodes;
  v_edge public.node_edge;
  v_is_demo boolean;
begin
  begin
    update public.invites set claims = claims + 1,
      status = case when claims + 1 >= max_claims then 'claimed'::public.invite_status else status end
    where token_hash = p_token_hash and status = 'open' and claims < max_claims and expires_at > p_now
    returning * into inv;
    if not found then
      return jsonb_build_object('error', 'already_claimed');
    end if;
    v_is_demo := inv.kind = 'demo';
    v_edge := case when inv.kind = 'demo' then 'demo'::public.node_edge else 'pass'::public.node_edge end;
    insert into public.nodes (player_id, parent_id, root_id, edge, depth, path, state, cursed_at, deadline_at, city, is_demo)
    values (p_claimer, inv.from_node_id, gen_random_uuid(), v_edge, 0, 'x', 'received', p_now,
            p_now + interval '7 days', p_city, v_is_demo)
    returning * into v_node;
    if inv.max_claims = 1 then
      update public.invites set claimed_node_id = v_node.id where id = inv.id;
    end if;
    insert into public.events (type, node_id, player_id, client_event_id, is_demo)
    values (case when v_is_demo then 'demo_joined'::public.event_type else 'claimed'::public.event_type end,
            v_node.id, p_claimer, p_client_event_id, v_is_demo);
  exception when unique_violation then
    return jsonb_build_object('error', 'already_cursed');
  end;
  return jsonb_build_object('node', to_jsonb(v_node) - 'path', 'invite_kind', inv.kind);
end $$;

-- Delete my Haunt (FR-PRIV-009, §12.7). One transaction. Returns storage paths for the route to remove.
create function public.delete_haunt(p_player uuid, p_tombstone uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_paths text[];
begin
  select coalesce(array_agg(storage_path), '{}') into v_paths from public.polaroids where author_id = p_player;
  select v_paths || coalesce(array_agg(avatar_path), '{}') into v_paths
    from public.profiles where player_id = p_player and avatar_path is not null;
  -- end any running curse (never notifies anyone), then hand the chain nodes to the tombstone so The Spread stays intact
  update public.nodes set state = 'broken', broken_at = now()
    where player_id = p_player and state in ('received','warmed','summoned','rewound');
  update public.invites set status = 'revoked'
    where status = 'open' and from_node_id in (select id from public.nodes where player_id = p_player);
  update public.nodes set player_id = p_tombstone where player_id = p_player;
  update public.events set player_id = null, result = null where player_id = p_player;
  -- rooms the player was in: delete content (moves + state) for both sides
  delete from public.rooms r using public.room_members m where m.room_id = r.id and m.player_id = p_player;
  -- everything else cascades from players: profile, bonds (+events), bond_invites, blocks, reports filed,
  -- whispers, polaroids (+tags, reactions), reactions, summon memberships/votes, summons created
  delete from public.players where id = p_player;
  insert into public.events (type) values ('haunt_deleted');
  return jsonb_build_object('paths', to_jsonb(v_paths));
end $$;

-- Create a summon atomically (members + options), §10.5.7 step 1. Validation is done by the route + reducer.
create function public.create_summon(p_creator uuid, p_tz text, p_kind public.summon_kind, p_title text,
                                     p_token_hash bytea, p_client_ref uuid, p_members uuid[], p_options jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; m uuid; o jsonb;
begin
  insert into public.summons (creator_id, creator_tz, kind, title, token_hash, next_rise_at, client_ref)
  values (p_creator, p_tz, p_kind, p_title, p_token_hash, now() + interval '7 days', p_client_ref)
  returning id into v_id;
  insert into public.summon_members (summon_id, player_id, is_creator) values (v_id, p_creator, true);
  foreach m in array p_members loop
    insert into public.summon_members (summon_id, player_id, is_creator) values (v_id, m, false);
  end loop;
  for o in select * from jsonb_array_elements(p_options) loop
    insert into public.summon_options (summon_id, starts_at, duration_min)
    values (v_id, (o->>'startsAt')::timestamptz, (o->>'durationMin')::smallint);
  end loop;
  if (select count(*) from public.summon_options where summon_id = v_id) < 2 then
    raise exception 'too_few_options' using errcode = 'check_violation';
  end if;
  return v_id;
end $$;

-- Upsert votes and auto-confirm the earliest all-yes future option inside the same transaction (FR-SUMMON-004).
create function public.cast_votes(p_summon uuid, p_voter uuid, p_votes jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb; v_members int; v_opt uuid; s public.summons;
begin
  select * into s from public.summons where id = p_summon for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  for v in select * from jsonb_array_elements(p_votes) loop
    if not exists (select 1 from public.summon_options where id = (v->>'optionId')::uuid and summon_id = p_summon) then
      return jsonb_build_object('error', 'invalid_request');
    end if;
    insert into public.summon_votes (option_id, voter_id, value, updated_at)
    values ((v->>'optionId')::uuid, p_voter, (v->>'value')::public.summon_vote_value, now())
    on conflict (option_id, voter_id) do update set value = excluded.value, updated_at = now();
  end loop;
  select count(*) into v_members from public.summon_members where summon_id = p_summon;
  select o.id into v_opt from public.summon_options o
  where o.summon_id = p_summon and o.starts_at > now()
    and (select count(*) from public.summon_votes sv where sv.option_id = o.id and sv.value = 'yes') = v_members
  order by o.starts_at asc limit 1;
  if v_opt is not null then
    update public.summons set status = 'confirmed', confirmed_option_id = v_opt, confirmed_at = now()
    where id = p_summon and status = 'open';
    return jsonb_build_object('confirmed', true, 'optionId', v_opt);
  end if;
  return jsonb_build_object('confirmed', false);
end $$;

-- Atomic seat-1 join (FR-ENGINE-004). The route computed the new engine state with the shared reducer.
create function public.join_room(p_room uuid, p_player uuid, p_expected_version int, p_state jsonb,
                                 p_turn_seat smallint)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.rooms;
begin
  select * into r from public.rooms where id = p_room for update;
  if not found then return jsonb_build_object('error', 'not_found'); end if;
  if r.version <> p_expected_version then return jsonb_build_object('error', 'version_conflict'); end if;
  begin
    insert into public.room_members (room_id, seat, player_id) values (p_room, 1, p_player);
  exception when unique_violation then
    return jsonb_build_object('error', 'room_full');
  end;
  update public.rooms set status = 'active', version = version + 1, state = p_state, turn_seat = p_turn_seat,
                          updated_at = now()
  where id = p_room returning * into r;
  return jsonb_build_object('version', r.version, 'status', r.status);
end $$;

------------------------------------------------------------------------------------------------------------------
-- Sweep (FR-OPS-002, §13.5). Idempotent; ≤ 1,000 rows per table per run. Returns counts and storage paths that
-- the route deletes through the Storage API.
------------------------------------------------------------------------------------------------------------------
create function public.take_sweep_lease(p_seconds int) returns boolean
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  update public.sweep_lease set locked_until = now() + make_interval(secs => p_seconds), last_run_at = now()
  where id = 1 and locked_until < now() returning true into ok;
  return coalesce(ok, false);
end $$;
create function public.release_sweep_lease() returns void
language sql security definer set search_path = public as $$
  update public.sweep_lease set locked_until = 'epoch' where id = 1
$$;

create function public.sweep_run(p_now timestamptz) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_lapsed int := 0; v_reminders int := 0; v_expired int := 0; v_risen int := 0; v_flickers int := 0;
  v_deleted int := 0; n int; r record; v_paths text[] := '{}'; v_day int; v_tz text; v_at timestamptz;
begin
  -- 1. lapse curses (T11); players with a Haunt get a curse_reminder {lapsed:true}
  for r in
    with due as (
      select id from public.nodes
      where state in ('received','warmed','summoned','rewound') and deadline_at <= p_now
      order by deadline_at limit 1000 for update skip locked
    )
    update public.nodes n set state = 'lapsed', lapsed_at = p_now from due where n.id = due.id
    returning n.id, n.player_id, n.is_demo
  loop
    v_lapsed := v_lapsed + 1;
    insert into public.events (type, node_id, is_demo) values ('lapsed', r.id, r.is_demo);
    if exists (select 1 from public.profiles where player_id = r.player_id) then
      perform public.add_whisper(r.player_id, 'curse_reminder', null, r.id, '{"lapsed":true}'::jsonb, 'lapsed');
    end if;
  end loop;

  -- 2. D1/D3/D6 19:00-local reminders for unlifted curses of Haunt holders (dedupe: node id + day)
  for r in
    select n.id, n.player_id, n.deadline_at, coalesce(pr.tz, p.tz, 'Asia/Kolkata') as tz
    from public.nodes n
    join public.profiles pr on pr.player_id = n.player_id
    join public.players p on p.id = n.player_id
    where n.state in ('received','warmed','summoned','rewound') and not n.is_demo
    limit 2000
  loop
    v_tz := r.tz;
    foreach v_day in array array[1, 3, 6] loop
      begin
        v_at := ((date_trunc('day', (r.deadline_at - interval '7 days') at time zone v_tz)
                  + make_interval(days => v_day) + interval '19 hours') at time zone v_tz);
      exception when others then
        v_at := ((date_trunc('day', (r.deadline_at - interval '7 days') at time zone 'UTC')
                  + make_interval(days => v_day) + interval '19 hours') at time zone 'UTC');
      end;
      if p_now >= v_at and p_now < r.deadline_at then
        if public.add_whisper(r.player_id, 'curse_reminder', null, r.id, jsonb_build_object('day', v_day),
                              'day' || v_day || ':' || extract(epoch from r.deadline_at)::bigint) is not null then
          v_reminders := v_reminders + 1;
        end if;
      end if;
    end loop;
  end loop;

  -- 3. expiries
  update public.invites set status = 'expired'
  where id in (select id from public.invites where status = 'open' and expires_at <= p_now limit 1000);
  get diagnostics n = row_count; v_expired := v_expired + n;
  update public.bond_invites set status = 'expired'
  where id in (select id from public.bond_invites where status = 'open' and expires_at <= p_now limit 1000);
  get diagnostics n = row_count; v_expired := v_expired + n;
  update public.rooms set status = 'expired', updated_at = p_now, version = version + 1
  where id in (select id from public.rooms where status in ('waiting','active') and expires_at <= p_now limit 1000);
  get diagnostics n = row_count; v_expired := v_expired + n;
  update public.bonds set status = 'ended', ended_at = p_now, ended_reason = 'expired'
  where id in (select id from public.bonds where status = 'pending' and created_at <= p_now - interval '30 days'
               limit 1000);
  get diagnostics n = row_count; v_expired := v_expired + n;

  -- 4. summons rise at +7/+14/+21 days, expire at +28 (P-SUMMON-c)
  for r in select * from public.summons where status = 'open' and next_rise_at <= p_now
           order by next_rise_at limit 1000 for update skip locked
  loop
    if r.rise_count >= 3 then
      update public.summons set status = 'expired', expired_at = p_now where id = r.id;
    else
      update public.summons set rise_count = rise_count + 1, next_rise_at = p_now + interval '7 days' where id = r.id;
      v_risen := v_risen + 1;
      perform public.add_whisper(m.player_id, 'summon_new', r.creator_id, r.id,
                                 jsonb_build_object('rise', r.rise_count + 1), 'rise' || (r.rise_count + 1))
      from public.summon_members m where m.summon_id = r.id;
    end if;
  end loop;

  -- 5. candle band-entry whispers: Lit → Flickering, once per entry (P-CANDLE-h)
  for r in
    select b.* from public.bonds b
    where b.status = 'active' and not b.is_demo
      and b.last_event_at between p_now - interval '30 days' and p_now - interval '6 days'
      and (b.last_band_notified is null or b.last_band_notified = 'lit')
      and public.candle_state_of(public.candle_flame(b.stored_flame, b.last_event_at, p_now)) = 'flickering'
    limit 1000
  loop
    update public.bonds set last_band_notified = 'flickering' where id = r.id;
    perform public.add_whisper(r.player_lo, 'candle_flickering', r.player_hi, r.id,
      jsonb_build_object('flame', floor(public.candle_flame(r.stored_flame, r.last_event_at, p_now))::int),
      'entry:' || extract(epoch from r.last_event_at)::bigint);
    perform public.add_whisper(r.player_hi, 'candle_flickering', r.player_lo, r.id,
      jsonb_build_object('flame', floor(public.candle_flame(r.stored_flame, r.last_event_at, p_now))::int),
      'entry:' || extract(epoch from r.last_event_at)::bigint);
    insert into public.events (type) values ('candle_band_down');
    v_flickers := v_flickers + 1;
  end loop;

  -- 6. retention (§12.11)
  delete from public.whispers where id in (select id from public.whispers where created_at < p_now - interval '30 days' limit 1000);
  get diagnostics n = row_count; v_deleted := v_deleted + n;
  delete from public.rate_limits where ctid in (select ctid from public.rate_limits where window_start < p_now - interval '48 hours' limit 1000);
  get diagnostics n = row_count; v_deleted := v_deleted + n;
  delete from public.bond_events where id in (select id from public.bond_events where at < p_now - interval '90 days' limit 1000);
  get diagnostics n = row_count; v_deleted := v_deleted + n;
  update public.events set result = null
  where id in (select id from public.events where result is not null and at < p_now - interval '7 days' limit 1000);
  delete from public.room_moves where room_id in (
    select id from public.rooms where status in ('finished','abandoned','expired')
      and updated_at < p_now - interval '7 days' and not (state ? 'summary') limit 1000);
  get diagnostics n = row_count; v_deleted := v_deleted + n;
  update public.rooms set state = jsonb_build_object('summary', jsonb_build_object(
      'kind', kind, 'status', status, 'winnerSeat', winner_seat, 'finishedAt', finished_at,
      'scores', state #> '{game,scores}'))
  where id in (select id from public.rooms where status in ('finished','abandoned','expired')
               and updated_at < p_now - interval '7 days' and not (state ? 'summary') limit 1000);
  delete from public.reports where id in (select id from public.reports where resolved_at < p_now - interval '90 days' limit 1000);
  get diagnostics n = row_count; v_deleted := v_deleted + n;
  delete from public.invites where id in (select id from public.invites
    where status in ('open','expired','revoked') and created_at < p_now - interval '12 months' limit 1000);
  get diagnostics n = row_count; v_deleted := v_deleted + n;
  -- hidden Polaroids older than 30 days and author-deleted ones: hard delete; return objects for the Storage API
  with gone as (
    delete from public.polaroids where id in (
      select id from public.polaroids
      where (hidden_at is not null and hidden_at < p_now - interval '30 days') or deleted_at is not null
      limit 1000)
    returning storage_path
  ) select v_paths || coalesce(array_agg(storage_path), '{}') into v_paths from gone;
  -- orphan storage objects (uploaded, never posted) older than 24 h
  select v_paths || coalesce(array_agg(o.name), '{}') into v_paths
  from (select name from storage.objects so
        where so.bucket_id = 'polaroids' and so.created_at < p_now - interval '24 hours'
          and not exists (select 1 from public.polaroids p where p.storage_path = so.name)
          and not exists (select 1 from public.profiles pr where pr.avatar_path = so.name)
        limit 1000) o;
  -- anonymous auth users with no player activity after 30 days
  delete from auth.users u where u.id in (
    select au.id from auth.users au
    where au.is_anonymous and au.created_at < p_now - interval '30 days'
      and not exists (select 1 from public.nodes n where n.player_id = au.id)
      and not exists (select 1 from public.profiles pr where pr.player_id = au.id)
    limit 1000);
  get diagnostics n = row_count; v_deleted := v_deleted + n;
  delete from public.players p where p.id in (
    select pl.id from public.players pl
    where not pl.is_demo and not pl.is_bot and not pl.is_tombstone and pl.created_at < p_now - interval '30 days'
      and not exists (select 1 from auth.users au where au.id = pl.id)
      and not exists (select 1 from public.nodes n where n.player_id = pl.id)
    limit 1000);

  return jsonb_build_object('lapsed', v_lapsed, 'reminders', v_reminders, 'expired', v_expired,
                            'risen', v_risen, 'flickers', v_flickers, 'deleted', v_deleted,
                            'paths', to_jsonb(v_paths));
end $$;
