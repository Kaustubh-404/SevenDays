-- 0006: Arcade (§12.6). Demo Ghost games are client-only and create no rooms row.

create table public.rooms (
  id                uuid primary key default gen_random_uuid(),
  kind              public.room_kind not null,
  mode              public.room_mode not null,
  status            public.room_status not null default 'waiting',
  bond_id           uuid references public.bonds(id) on delete set null,
  created_by        uuid not null references public.players(id) on delete cascade,
  invite_token_hash bytea not null unique,                  -- /g/[token]; key (if any) only in #k=
  e2e               boolean not null,
  state             jsonb not null,                         -- engine state; ciphertext envelopes when e2e
  version           int not null default 0,
  turn_seat         smallint check (turn_seat in (0,1)),
  winner_seat       smallint check (winner_seat in (0,1)),
  rematch_of        uuid references public.rooms(id) on delete set null,
  last_move_at      timestamptz,
  nudged_at         timestamptz,
  finished_at       timestamptz,
  client_ref        uuid,
  is_demo           boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  expires_at        timestamptz not null,                   -- created_at + 7 days
  unique (created_by, client_ref),
  check (e2e = (kind in ('since_we_last_spoke','remember_when'))),
  check (mode = case kind when 'coffin_drop' then 'alternating_turns'::public.room_mode
                          when 'tracking' then 'realtime'::public.room_mode
                          else 'sealed_rounds'::public.room_mode end),
  check (octet_length(state::text) <= 65536)
);
create index rooms_bond_idx on public.rooms(bond_id, updated_at desc);
create index rooms_status_idx on public.rooms(status, expires_at);

create table public.room_members (
  room_id   uuid not null references public.rooms(id) on delete cascade,
  seat      smallint not null check (seat in (0,1)),
  player_id uuid not null references public.players(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, seat),
  unique (room_id, player_id)
);
create index room_members_player_idx on public.room_members(player_id);

create table public.room_moves (
  id         bigserial primary key,
  room_id    uuid not null references public.rooms(id) on delete cascade,
  version    int not null,                -- the room version this move produced
  seat       smallint not null check (seat in (0,1)),
  payload    jsonb not null,              -- plaintext for quick games; {type, round, iv, ct} for e2e (ct ≤ 4 KB)
  created_at timestamptz not null default now(),
  unique (room_id, version),
  check (octet_length(payload::text) <= 8192)
);

-- P-GAME-track-b: realtime rooms never store moves.
create function public.trg_room_moves_no_realtime() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select mode from public.rooms where id = new.room_id) = 'realtime' then
    raise exception 'realtime rooms store no moves' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger trg_room_moves_no_realtime before insert on public.room_moves
  for each row execute function public.trg_room_moves_no_realtime();
