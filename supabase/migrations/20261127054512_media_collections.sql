-- ADR 0105: shared collections reference existing photos/videos, never duplicate media.
alter table public.try_on_looks add constraint try_on_looks_workspace_id_id_unique unique (workspace_id,id);
create table public.media_collections (
  id text primary key check (id ~ '^collection_[0-9a-f-]{36}$'),
  workspace_id text not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60 and name=btrim(name)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(workspace_id,id)
);
create unique index media_collections_name_unique on public.media_collections(workspace_id,lower(name));
create table public.media_collection_items (
  workspace_id text not null,
  collection_id text not null,
  media_id text not null,
  added_at timestamptz not null default now(),
  primary key(collection_id,media_id),
  foreign key(workspace_id,collection_id) references public.media_collections(workspace_id,id) on delete cascade,
  foreign key(workspace_id,media_id) references public.try_on_looks(workspace_id,id) on delete cascade
);
create index media_collection_items_media_idx on public.media_collection_items(workspace_id,media_id);
alter table public.media_collections enable row level security;
alter table public.media_collection_items enable row level security;
-- Application server derives the workspace from the verified session. No client Data API access.
revoke all on public.media_collections,public.media_collection_items from anon,authenticated;
