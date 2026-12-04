-- 0008: row-level security (§12.9) and Realtime authorisation (§12.10).
-- RLS is enabled on EVERY table. There are NO insert/update/delete policies for anon or authenticated:
-- every write goes through /api/* with the service role.

alter table public.players        enable row level security;
alter table public.nodes          enable row level security;
alter table public.invites        enable row level security;
alter table public.ghost_links    enable row level security;
alter table public.stats          enable row level security;
alter table public.events         enable row level security;
alter table public.rate_limits    enable row level security;
alter table public.sweep_lease    enable row level security;
alter table public.profiles       enable row level security;
alter table public.bonds          enable row level security;
alter table public.bond_events    enable row level security;
alter table public.bond_invites   enable row level security;
alter table public.blocks         enable row level security;
alter table public.reports        enable row level security;
alter table public.whispers       enable row level security;
alter table public.polaroids      enable row level security;
alter table public.polaroid_tags  enable row level security;
alter table public.reactions      enable row level security;
alter table public.summons        enable row level security;
alter table public.summon_members enable row level security;
alter table public.summon_options enable row level security;
alter table public.summon_votes   enable row level security;
alter table public.rooms          enable row level security;
alter table public.room_members   enable row level security;
alter table public.room_moves     enable row level security;

-- Tables with no client policy at all: invites, ghost_links, bond_invites, rate_limits, reports, events,
-- room_moves, sweep_lease (service role only).

create policy players_self on public.players for select to authenticated using (id = auth.uid());
-- The Spread uses /api/chain's anonymised projection, never this table.
create policy nodes_own on public.nodes for select to authenticated using (player_id = auth.uid());
create policy stats_public on public.stats for select to anon, authenticated using (true);
create policy profiles_visible on public.profiles for select to authenticated using (
  player_id = auth.uid()
  or (public.are_bonded(auth.uid(), player_id) and not public.is_blocked_either(auth.uid(), player_id))
);
create policy bonds_member on public.bonds for select to authenticated using (auth.uid() in (player_lo, player_hi));
create policy bond_events_member on public.bond_events for select to authenticated using (public.is_bond_member(bond_id));
create policy blocks_own on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy whispers_own on public.whispers for select to authenticated using (recipient_id = auth.uid());
create policy polaroids_visible on public.polaroids for select to authenticated using (
  deleted_at is null and (
    author_id = auth.uid()
    or (hidden_at is null and public.are_bonded(auth.uid(), author_id)
        and not public.is_blocked_either(auth.uid(), author_id))
  )
);
create policy polaroid_tags_visible on public.polaroid_tags for select to authenticated using (public.can_see_polaroid(polaroid_id));
create policy reactions_visible on public.reactions for select to authenticated using (
  player_id = auth.uid()
  or exists (select 1 from public.polaroids p where p.id = polaroid_id and p.author_id = auth.uid())
);
create policy summons_member on public.summons for select to authenticated using (public.is_summon_member(id));
create policy summon_members_member on public.summon_members for select to authenticated using (public.is_summon_member(summon_id));
create policy summon_options_member on public.summon_options for select to authenticated using (public.is_summon_member(summon_id));
create policy summon_votes_member on public.summon_votes for select to authenticated using (
  exists (select 1 from public.summon_options o where o.id = option_id and public.is_summon_member(o.summon_id))
);
create policy rooms_member on public.rooms for select to authenticated using (public.is_room_member(id));
create policy room_members_member on public.room_members for select to authenticated using (public.is_room_member(room_id));

-- open_reports is for the team (dashboard / service role) only
revoke all on public.open_reports from anon, authenticated;

------------------------------------------------------------------------------------------------------------------
-- Function privileges: service-role RPCs are not callable by clients. RLS helpers stay callable by
-- `authenticated` because policies run with the caller's privileges.
------------------------------------------------------------------------------------------------------------------
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
grant execute on function public.are_bonded(uuid, uuid) to authenticated;
grant execute on function public.is_blocked_either(uuid, uuid) to authenticated;
grant execute on function public.is_bond_member(uuid) to authenticated;
grant execute on function public.is_room_member(uuid) to authenticated;
grant execute on function public.is_summon_member(uuid) to authenticated;
grant execute on function public.can_see_polaroid(uuid) to authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

------------------------------------------------------------------------------------------------------------------
-- Realtime authorisation on realtime.messages (§12.10)
--  spread       : public channel (no policy needed to receive); clients never send
--  room:<uuid>  : private; members receive broadcast + presence; members may send presence only
--                 (the stretch Tracking game also allows member broadcast `dial`/`hint`/`locked`)
--  user:<uuid>  : private; only that user receives; nobody sends
------------------------------------------------------------------------------------------------------------------
create function public.realtime_room_id() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare t text := realtime.topic();
begin
  if t like 'room:%' then
    begin return split_part(t, ':', 2)::uuid; exception when others then return null; end;
  end if;
  return null;
end $$;
create function public.realtime_user_id() returns uuid
language plpgsql stable security definer set search_path = public as $$
declare t text := realtime.topic();
begin
  if t like 'user:%' then
    begin return split_part(t, ':', 2)::uuid; exception when others then return null; end;
  end if;
  return null;
end $$;
grant execute on function public.realtime_room_id() to authenticated;
grant execute on function public.realtime_user_id() to authenticated;

create policy rt_receive_room on realtime.messages for select to authenticated using (
  realtime.messages.extension in ('broadcast', 'presence')
  and public.realtime_room_id() is not null
  and public.is_room_member(public.realtime_room_id())
);
create policy rt_receive_user on realtime.messages for select to authenticated using (
  realtime.messages.extension = 'broadcast'
  and public.realtime_user_id() = auth.uid()
);
create policy rt_send_room_presence on realtime.messages for insert to authenticated with check (
  public.realtime_room_id() is not null
  and public.is_room_member(public.realtime_room_id())
  and (
    realtime.messages.extension = 'presence'
    or (realtime.messages.extension = 'broadcast'
        and exists (select 1 from public.rooms r where r.id = public.realtime_room_id() and r.mode = 'realtime'))
  )
);
