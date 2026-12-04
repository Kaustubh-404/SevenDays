-- 0003: The Haunt (§12.3): profiles, bonds, bond_events, bond_invites, blocks, reports, whispers.

create table public.profiles (
  player_id         uuid primary key references public.players(id) on delete cascade,
  handle            extensions.citext not null unique
                    check (handle ~ '^[a-z][a-z0-9_.]{2,19}$' and handle !~ '\.\.' and handle !~ '\.$'),
                    -- reserved list and the profanity filter are checked in the route
  previous_handle   extensions.citext,               -- held for 30 days after a change; /u/old redirects
  handle_changed_at timestamptz,                     -- change allowed at most once per 30 days (FR-PROF-003)
  display_name      text not null check (char_length(display_name) between 2 and 30),
  epitaph           text check (char_length(epitaph) <= 80),
  avatar_kind       public.avatar_kind not null default 'costume',
  costume_id        text not null default 'bedsheet_ghost'
                    check (costume_id in ('pumpkin','bedsheet_ghost','vampire','witch','skeleton','mummy','zombie',
                                          'black_cat','bat','scarecrow','diya_spirit','vhs_head')),
  avatar_path       text check (avatar_path is null or char_length(avatar_path) <= 200),
  tz                text check (tz is null or char_length(tz) <= 64),
  show_city         boolean not null default false,
  search_hidden_at  timestamptz,                     -- set at 3 distinct profile reports, pending review
  claimed_at        timestamptz not null default now(),
  is_demo           boolean not null default false,
  check (avatar_kind = 'costume' or avatar_path is not null)
);
create unique index profiles_previous_handle_uidx on public.profiles(previous_handle) where previous_handle is not null;

create table public.bonds (
  id                 uuid primary key default gen_random_uuid(),
  player_lo          uuid not null references public.players(id) on delete cascade,
  player_hi          uuid not null references public.players(id) on delete cascade,
  requested_by       uuid not null references public.players(id) on delete cascade,
  status             public.bond_status not null default 'pending',
  origin             public.bond_origin not null,
  auto_accept        boolean not null default false,  -- FR-BOND-007
  stored_flame       numeric not null default 100 check (stored_flame between 0 and 100),  -- continuous (§8.6 worked examples)
  last_event_at      timestamptz not null default now(),
  last_band_notified public.candle_state,
  formed_at          timestamptz,
  ended_at           timestamptz,
  ended_by           uuid references public.players(id) on delete set null,
  ended_reason       text check (ended_reason in ('ended','blocked','declined','expired')),
  is_demo            boolean not null default false,
  created_at         timestamptz not null default now(),
  check (player_lo < player_hi),
  check (requested_by in (player_lo, player_hi)),
  unique (player_lo, player_hi)                       -- P-BOND-a: one row per unordered pair
);
create index bonds_lo_idx on public.bonds(player_lo) where status = 'active';
create index bonds_hi_idx on public.bonds(player_hi) where status = 'active';
create index bonds_status_idx on public.bonds(status, last_event_at);

create table public.bond_events (
  id            bigserial primary key,
  bond_id       uuid not null references public.bonds(id) on delete cascade,
  actor_id      uuid references public.players(id) on delete set null,
  kind          public.bond_event_kind not null,
  source_id     text not null check (char_length(source_id) <= 160),  -- idempotency key (§8.6)
  delta_applied smallint not null default 0,
  at            timestamptz not null default now()
);
create index bond_events_bond_kind_at on public.bond_events(bond_id, kind, at desc);
create index bond_events_source_idx   on public.bond_events(bond_id, kind, source_id);

create table public.bond_invites (                -- "Haunt me" one-time links (/h/[token])
  id              uuid primary key default gen_random_uuid(),
  token_hash      bytea not null unique,
  from_player_id  uuid not null references public.players(id) on delete cascade,
  status          public.invite_status not null default 'open',
  claimed_by      uuid references public.players(id) on delete set null,
  client_ref      uuid,
  expires_at      timestamptz not null,
  created_at      timestamptz not null default now(),
  unique (from_player_id, client_ref)
);

create table public.blocks (
  blocker_id uuid not null references public.players(id) on delete cascade,
  blocked_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks(blocked_id);

create table public.reports (
  id          uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.players(id) on delete cascade,
  target_type public.report_target not null,
  target_id   uuid not null,
  reason      public.report_reason not null,
  note        text check (char_length(note) <= 280),   -- optional; team only
  status      public.report_status not null default 'open',
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  unique (reporter_id, target_type, target_id)        -- "distinct reporters"
);
create index reports_target_idx on public.reports(target_type, target_id);

create view public.open_reports with (security_invoker = true) as
  select target_type, target_id, reason, count(*) as reporters, min(created_at) as first_at
  from public.reports where status = 'open' group by 1,2,3;

create table public.whispers (
  id             uuid primary key default gen_random_uuid(),
  recipient_id   uuid not null references public.players(id) on delete cascade,
  kind           public.whisper_kind not null,
  actor_id       uuid references public.players(id) on delete set null,
  ref_id         uuid,                                 -- bond / room / polaroid / summon / node
  payload        jsonb not null default '{}'::jsonb,   -- whitelisted keys only (spec-decisions #7)
  dedupe_bucket  text not null default '' check (char_length(dedupe_bucket) <= 120),
  created_at     timestamptz not null default now(),
  read_at        timestamptz,
  check (payload - array['game_kind','rise','flame','round','cancelled','lapsed','day','count','response'] = '{}'::jsonb)
);
create index whispers_recipient_idx on public.whispers(recipient_id, created_at desc);
create unique index whispers_dedupe_uidx
  on public.whispers(recipient_id, kind, coalesce(ref_id, '00000000-0000-0000-0000-000000000000'::uuid), dedupe_bucket);
