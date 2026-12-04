-- 0010: helpers added during the build (docs/spec-decisions.md).

-- P-SUMMON-d: when a bond ends, the two players leave each other's open summons (a summon left with only its
-- creator is cancelled). Same rule as the block cascade, without blocking.
create function public.summons_prune_unbonded(p_a uuid, p_b uuid) returns void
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
    end if;
  end loop;
end $$;
revoke all on function public.summons_prune_unbonded(uuid, uuid) from public, anon, authenticated;
grant execute on function public.summons_prune_unbonded(uuid, uuid) to service_role;
