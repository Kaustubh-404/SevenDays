-- 0011: when a block or an ended bond removes a member from an open summon, "every member" is a smaller set, so the
-- earliest future option on which every remaining member voted yes confirms now (P-SUMMON-b, mirrors
-- packages/haunt-core summonReducer `member_removed`). Effects: summon_confirmed whispers + bond events.

create function public.summon_reconfirm(p_summon uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_members int; v_opt uuid; s record; a uuid; b uuid;
begin
  select * into s from public.summons where id = p_summon for update;
  if not found or s.status <> 'open' then return false; end if;
  select count(*) into v_members from public.summon_members where summon_id = p_summon;
  if v_members <= 1 then return false; end if;
  select o.id into v_opt from public.summon_options o
  where o.summon_id = p_summon and o.starts_at > now()
    and (select count(*) from public.summon_votes sv
         join public.summon_members m on m.summon_id = p_summon and m.player_id = sv.voter_id
         where sv.option_id = o.id and sv.value = 'yes') = v_members
  order by o.starts_at asc limit 1;
  if v_opt is null then return false; end if;
  update public.summons set status = 'confirmed', confirmed_option_id = v_opt, confirmed_at = now() where id = p_summon;
  perform public.add_whisper(m.player_id, 'summon_confirmed', s.creator_id, p_summon, '{}'::jsonb, p_summon::text)
  from public.summon_members m where m.summon_id = p_summon;
  for a, b in
    select m1.player_id, m2.player_id from public.summon_members m1
    join public.summon_members m2 on m2.summon_id = m1.summon_id and m1.player_id < m2.player_id
    where m1.summon_id = p_summon
  loop
    insert into public.bond_events (bond_id, actor_id, kind, source_id, at)
    select bd.id, s.creator_id, 'summon_confirmed', p_summon::text, now()
    from public.bonds bd where bd.player_lo = a and bd.player_hi = b and bd.status = 'active';
  end loop;
  return true;
end $$;

create or replace function public.summons_prune_unbonded(p_a uuid, p_b uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s record;
begin
  for s in select sm.summon_id, su.creator_id from public.summon_members sm
           join public.summons su on su.id = sm.summon_id
           where su.status = 'open'
             and ((su.creator_id = p_a and sm.player_id = p_b) or (su.creator_id = p_b and sm.player_id = p_a))
  loop
    delete from public.summon_votes v using public.summon_options o
      where v.option_id = o.id and o.summon_id = s.summon_id and v.voter_id in (p_a, p_b) and v.voter_id <> s.creator_id;
    delete from public.summon_members
      where summon_id = s.summon_id and player_id in (p_a, p_b) and player_id <> s.creator_id;
    if (select count(*) from public.summon_members where summon_id = s.summon_id) <= 1 then
      update public.summons set status = 'cancelled', cancelled_at = now() where id = s.summon_id and status = 'open';
    else
      perform public.summon_reconfirm(s.summon_id);
    end if;
  end loop;
end $$;

create or replace function public.trg_blocks_cascade() returns trigger
language plpgsql security definer set search_path = public as $$
declare a uuid := new.blocker_id; b uuid := new.blocked_id;
begin
  update public.bonds set status = 'ended', ended_at = now(), ended_by = a, ended_reason = 'blocked', auto_accept = false
  where player_lo = least(a, b) and player_hi = greatest(a, b) and status in ('pending','active');
  -- shared summons: same rule as an ended bond (members leave; a lone creator's summon is cancelled; re-check confirm)
  perform public.summons_prune_unbonded(a, b);
  update public.rooms r set status = 'abandoned', updated_at = now(), version = version + 1
  where r.status in ('waiting','active')
    and exists (select 1 from public.room_members m where m.room_id = r.id and m.player_id = a)
    and exists (select 1 from public.room_members m where m.room_id = r.id and m.player_id = b);
  return null;
end $$;

revoke all on function public.summon_reconfirm(uuid) from public, anon, authenticated;
grant execute on function public.summon_reconfirm(uuid) to service_role;
