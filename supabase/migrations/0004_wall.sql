-- 0004: Memory Wall (§12.4) + the private storage bucket (§12.8).

create table public.polaroids (
  id            uuid primary key default gen_random_uuid(),
  author_id     uuid not null references public.players(id) on delete cascade,
  storage_path  text not null unique check (char_length(storage_path) <= 200),  -- '{player_id}/{uuid}.{webp|jpg}'
  width         int not null check (width between 1 and 1600),
  height        int not null check (height between 1 and 1600),
  bytes         int not null check (bytes between 1 and 2097152),
  caption       text check (char_length(caption) <= 280),
  alt           text not null default '' check (char_length(alt) <= 200),       -- spec-decisions #8
  report_count  int not null default 0,
  hidden_at     timestamptz,
  hidden_reason text check (hidden_reason is null or char_length(hidden_reason) <= 40),
  deleted_at    timestamptz,
  client_ref    uuid,
  is_demo       boolean not null default false,
  created_at    timestamptz not null default now(),
  unique (author_id, client_ref)
);
create index polaroids_author_created on public.polaroids(author_id, created_at desc) where deleted_at is null;

create table public.polaroid_tags (
  polaroid_id uuid not null references public.polaroids(id) on delete cascade,
  tagged_id   uuid not null references public.players(id) on delete cascade,
  primary key (polaroid_id, tagged_id)
);
create index polaroid_tags_tagged_idx on public.polaroid_tags(tagged_id);

create table public.reactions (
  polaroid_id uuid not null references public.polaroids(id) on delete cascade,
  player_id   uuid not null references public.players(id) on delete cascade,
  kind        public.reaction_kind not null,
  created_at  timestamptz not null default now(),
  primary key (polaroid_id, player_id, kind)
);

-- Private bucket: 2 MB, WebP/JPEG only. No storage.objects policies for anon/authenticated (§12.8):
-- uploads only via service-role signed upload URLs, downloads only via signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('polaroids', 'polaroids', false, 2097152, array['image/webp','image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 2097152,
  allowed_mime_types = array['image/webp','image/jpeg'];
