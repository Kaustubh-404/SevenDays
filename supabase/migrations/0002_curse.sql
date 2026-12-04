-- 0002: curse tables (§12.2): players, nodes, invites, ghost_links, stats, events, rate_limits.
-- players has NO name column. The curser's display name travels only in URL fragments (#f=).

create table public.players (
  id           uuid primary key,                       -- = auth.users.id (auth.uid()); no FK: tombstone/demo rows have no auth user
  city         text,                                    -- opt-in only, coarse, from edge headers
  country      char(2),                                 -- opt-in only
  tz           text,                                    -- IANA zone; for reminders
  age_ok       boolean not null default false,          -- self-declared 18+
  city_opt_in  boolean not null default false,
  is_demo      boolean not null default false,
  is_bot       boolean not null default false,          -- Kavya (DEMO GHOST · bot)
  is_tombstone boolean not null default false,          -- inherits nodes on "Delete my Haunt"
  created_at   timestamptz not null default now(),
  check (city is null or char_length(city) <= 60),
  check (tz is null or char_length(tz) <= 64)
);

create table public.nodes (
  id                uuid primary key default gen_random_uuid(),
  player_id         uuid not null references public.players(id) on delete cascade,
  parent_id         uuid references public.nodes(id),
  root_id           uuid not null,
  edge              public.node_edge not null,
  depth             int not null check (depth >= 0),
  path              extensions.ltree not null,
  state             public.node_state not null default 'received',
  cursed_at         timestamptz not null default now(),
  deadline_at       timestamptz not null,
  warmed_at         timestamptz,
  summoned_at       timestamptz,
  lifted_at         timestamptz,
  reached_out_at    timestamptz,
  lapsed_at         timestamptz,
  broken_at         timestamptz,
  rewinds_used      smallint not null default 0 check (rewinds_used between 0 and 1),
  ghost_replied     public.ghost_reply not null default 'unknown',
  ghost_replied_at  timestamptz,
  ghost_verified_at timestamptz,
  passes_used       smallint not null default 0 check (passes_used between 0 and 3),
  city              text,
  is_demo           boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check ((edge = 'root') = (parent_id is null) or edge = 'demo'),
  check (deadline_at > cursed_at),
  check (state <> 'rewound' or rewinds_used = 1),
  check (state <> 'lifted' or (lifted_at is not null and reached_out_at is not null)),
  check (city is null or char_length(city) <= 60)
);
create index nodes_parent_idx   on public.nodes(parent_id);
create index nodes_root_idx     on public.nodes(root_id);
create index nodes_path_gist    on public.nodes using gist(path);
create index nodes_deadline_idx on public.nodes(state, deadline_at);
create index nodes_player_idx   on public.nodes(player_id, created_at desc);
create index nodes_updated_idx  on public.nodes(updated_at);
-- one active curse per player (FR-CURSE-005)
create unique index nodes_one_active_per_player
  on public.nodes(player_id) where state in ('received','warmed','summoned','rewound');

create table public.invites (
  id              uuid primary key default gen_random_uuid(),
  token_hash      bytea not null unique,               -- sha256(raw 128-bit token); raw never stored
  from_node_id    uuid references public.nodes(id) on delete cascade,
  kind            public.invite_kind not null,
  status          public.invite_status not null default 'open',
  max_claims      int not null default 1 check (max_claims >= 1),
  claims          int not null default 0 check (claims >= 0 and claims <= max_claims),
  claimed_node_id uuid references public.nodes(id) on delete set null,
  client_ref      uuid,
  expires_at      timestamptz not null,
  created_at      timestamptz not null default now(),
  unique (from_node_id, client_ref),
  check (kind <> 'pass' or from_node_id is not null)
);
create index invites_from_idx on public.invites(from_node_id);
create index invites_expiry_idx on public.invites(status, expires_at);

create table public.ghost_links (
  id               uuid primary key default gen_random_uuid(),
  token_hash       bytea not null unique,
  node_id          uuid not null references public.nodes(id) on delete cascade,
  verified_at      timestamptz,                         -- L1: the ghost's first human tap (POST), never set by GET
  response         public.ghost_response not null default 'none',
  joined_node_id   uuid references public.nodes(id) on delete set null,
  joined_player_id uuid references public.players(id) on delete set null,
  expires_at       timestamptz not null,                -- created_at + 30 days
  revoked_at       timestamptz,
  client_ref       uuid,
  created_at       timestamptz not null default now(),
  unique (node_id, client_ref)
);
create index ghost_links_node_idx on public.ghost_links(node_id);
-- No ghost identity of any kind is stored.

-- Counter definitions are owned by §7.4; all exclude is_demo nodes and is_bot players.
create table public.stats (
  id                smallint primary key default 1 check (id = 1),
  cursed            int not null default 0,
  passed            int not null default 0,
  reached_out       int not null default 0,
  verified          int not null default 0,
  replies_self      int not null default 0,
  replies_verified  int not null default 0,
  ghosts_joined     int not null default 0,
  lifted            int not null default 0,
  max_depth         int not null default 0,
  bonds             int not null default 0,
  games_finished    int not null default 0,
  cities            int not null default 0,
  updated_at        timestamptz not null default now(),
  last_broadcast_at timestamptz not null default 'epoch'   -- broadcast throttle (spec-decisions #17)
);
insert into public.stats (id) values (1);

create table public.events (
  id              bigserial primary key,
  type            public.event_type not null,
  node_id         uuid,
  player_id       uuid,                        -- needed for clientEventId dedupe; never exposed
  client_event_id uuid,                        -- FR-CURSE-020
  result          jsonb,                       -- first response, for idempotent replays; cleared after 7 days
  at              timestamptz not null default now(),
  meta            jsonb not null default '{}'::jsonb,
  is_demo         boolean not null default false,
  -- whitelisted meta keys only (FR-PRIV-005): channel, lang, game_kind, step, found
  check (meta - array['channel','lang','game_kind','step','found'] = '{}'::jsonb),
  check (not (meta ? 'found') or jsonb_typeof(meta->'found') = 'boolean'),
  check (coalesce(char_length(meta->>'channel'), 0) <= 32 and coalesce(char_length(meta->>'lang'), 0) <= 32
         and coalesce(char_length(meta->>'game_kind'), 0) <= 32 and coalesce(char_length(meta->>'step'), 0) <= 32)
);
create index events_type_at_idx on public.events(type, at);
create unique index events_client_event_uidx on public.events(player_id, client_event_id) where client_event_id is not null;

create table public.rate_limits (
  key          text not null,            -- e.g. 'draft:p:<uuid>', 'claim:ip:<sha256(ip||salt)>'
  window_start timestamptz not null,
  count        int not null default 0,
  primary key (key, window_start),
  check (char_length(key) <= 200)
);

-- Sweep lease (spec-decisions #18): at most one concurrent sweep.
create table public.sweep_lease (
  id           smallint primary key default 1 check (id = 1),
  locked_until timestamptz not null default 'epoch',
  last_run_at  timestamptz
);
insert into public.sweep_lease (id) values (1);
