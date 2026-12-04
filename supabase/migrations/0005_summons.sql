-- 0005: Summons (§12.5).

create table public.summons (
  id                  uuid primary key default gen_random_uuid(),
  creator_id          uuid not null references public.players(id) on delete cascade,
  creator_tz          text not null check (char_length(creator_tz) <= 64),
  kind                public.summon_kind not null,
  title               text not null check (char_length(title) between 1 and 60),
  status              public.summon_status not null default 'open',
  confirmed_option_id uuid,
  token_hash          bytea not null unique,                -- /s/[token]
  rise_count          smallint not null default 0 check (rise_count between 0 and 3),
  next_rise_at        timestamptz not null,                 -- created_at + 7 days
  client_ref          uuid,
  is_demo             boolean not null default false,
  created_at          timestamptz not null default now(),
  confirmed_at        timestamptz,
  cancelled_at        timestamptz,
  expired_at          timestamptz,
  unique (creator_id, client_ref),
  check ((status = 'confirmed') = (confirmed_option_id is not null))   -- P-SUMMON-a
);
create index summons_rise_idx on public.summons(status, next_rise_at);

create table public.summon_members (
  summon_id  uuid not null references public.summons(id) on delete cascade,
  player_id  uuid not null references public.players(id) on delete cascade,
  is_creator boolean not null default false,
  primary key (summon_id, player_id)
);
create index summon_members_player_idx on public.summon_members(player_id);

create table public.summon_options (
  id           uuid primary key default gen_random_uuid(),
  summon_id    uuid not null references public.summons(id) on delete cascade,
  starts_at    timestamptz not null,
  duration_min smallint not null default 60 check (duration_min between 15 and 600)
);
create index summon_options_summon_idx on public.summon_options(summon_id, starts_at);
alter table public.summons add constraint summons_confirmed_option_fk
  foreign key (confirmed_option_id) references public.summon_options(id) deferrable initially deferred;

create table public.summon_votes (
  option_id  uuid not null references public.summon_options(id) on delete cascade,
  voter_id   uuid not null references public.players(id) on delete cascade,
  value      public.summon_vote_value not null,
  updated_at timestamptz not null default now(),
  primary key (option_id, voter_id)
);
