-- Electronic Wardrobe durable data foundation.
--
-- This migration is intentionally provider-neutral PostgreSQL. Supabase is the
-- first host, while Firebase remains the authentication provider. All durable
-- product records are owned by a workspace, never directly by a Firebase UID.

create table public.app_users (
  id text primary key check (btrim(id) <> ''),
  username text,
  display_name text not null check (btrim(display_name) <> ''),
  avatar_url text,
  bio text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint app_users_username_not_blank
    check (username is null or btrim(username) <> '')
);

create unique index app_users_username_lower_key
  on public.app_users (lower(username))
  where username is not null;

create table public.auth_identities (
  id text primary key check (btrim(id) <> ''),
  app_user_id text not null references public.app_users (id) on delete cascade,
  provider text not null check (btrim(provider) <> ''),
  provider_subject text not null check (btrim(provider_subject) <> ''),
  linked_at timestamptz not null default now(),
  constraint auth_identities_provider_subject_key
    unique (provider, provider_subject)
);

create index auth_identities_app_user_id_idx
  on public.auth_identities (app_user_id);

create table public.workspaces (
  id text primary key check (btrim(id) <> ''),
  kind text not null check (kind in ('personal', 'shared')),
  display_name text not null check (btrim(display_name) <> ''),
  created_by_app_user_id text not null
    references public.app_users (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index workspaces_one_personal_per_creator_key
  on public.workspaces (created_by_app_user_id)
  where kind = 'personal';

create table public.workspace_memberships (
  workspace_id text not null references public.workspaces (id) on delete cascade,
  app_user_id text not null references public.app_users (id) on delete cascade,
  role text not null check (role in ('owner', 'editor', 'viewer')),
  status text not null default 'active'
    check (status in ('active', 'suspended', 'left')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, app_user_id)
);

create index workspace_memberships_user_access_idx
  on public.workspace_memberships (app_user_id, workspace_id)
  where status = 'active';

create index workspace_memberships_active_owner_idx
  on public.workspace_memberships (workspace_id)
  where status = 'active' and role = 'owner';

create table public.garments (
  id text primary key check (btrim(id) <> ''),
  workspace_id text not null references public.workspaces (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  brand text,
  category text not null check (
    category in ('outerwear', 'tops', 'bottoms', 'dresses', 'footwear', 'accessories')
  ),
  color text,
  material text,
  season text check (
    season is null or season in ('spring', 'summer', 'autumn', 'winter', 'all-season')
  ),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint garments_workspace_id_id_key unique (workspace_id, id)
);

create index garments_workspace_created_idx
  on public.garments (workspace_id, created_at desc, id desc);

create index garments_workspace_category_created_idx
  on public.garments (workspace_id, category, created_at desc, id desc);

create table public.assets (
  id text primary key check (btrim(id) <> ''),
  workspace_id text not null references public.workspaces (id) on delete cascade,
  storage_provider text not null check (btrim(storage_provider) <> ''),
  storage_key text not null check (btrim(storage_key) <> ''),
  mime_type text not null check (btrim(mime_type) <> ''),
  byte_size bigint not null check (byte_size >= 0),
  checksum text,
  lifecycle_state text not null default 'pending'
    check (lifecycle_state in ('pending', 'ready', 'failed', 'deleting')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assets_workspace_id_id_key unique (workspace_id, id),
  constraint assets_storage_locator_key
    unique (workspace_id, storage_provider, storage_key)
);

create index assets_workspace_created_idx
  on public.assets (workspace_id, created_at desc, id desc);

create table public.garment_assets (
  workspace_id text not null,
  garment_id text not null,
  asset_id text not null,
  role text not null check (role in ('front', 'back', 'view')),
  display_order integer not null default 0 check (display_order >= 0),
  created_at timestamptz not null default now(),
  primary key (garment_id, asset_id, role),
  constraint garment_assets_garment_workspace_fk
    foreign key (workspace_id, garment_id)
    references public.garments (workspace_id, id) on delete cascade,
  constraint garment_assets_asset_workspace_fk
    foreign key (workspace_id, asset_id)
    references public.assets (workspace_id, id) on delete cascade
);

create unique index garment_assets_canonical_role_key
  on public.garment_assets (garment_id, role)
  where role in ('front', 'back');

create index garment_assets_workspace_asset_idx
  on public.garment_assets (workspace_id, asset_id);

create index garment_assets_order_idx
  on public.garment_assets (garment_id, display_order, asset_id);

create table public.outfits (
  id text primary key check (btrim(id) <> ''),
  workspace_id text not null references public.workspaces (id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint outfits_workspace_id_id_key unique (workspace_id, id)
);

create index outfits_workspace_created_idx
  on public.outfits (workspace_id, created_at desc, id desc);

create table public.outfit_items (
  workspace_id text not null,
  outfit_id text not null,
  garment_id text not null,
  position integer not null check (position >= 0),
  created_at timestamptz not null default now(),
  primary key (outfit_id, garment_id),
  constraint outfit_items_outfit_position_key unique (outfit_id, position),
  constraint outfit_items_outfit_workspace_fk
    foreign key (workspace_id, outfit_id)
    references public.outfits (workspace_id, id) on delete cascade,
  constraint outfit_items_garment_workspace_fk
    foreign key (workspace_id, garment_id)
    references public.garments (workspace_id, id) on delete restrict
);

create index outfit_items_workspace_garment_idx
  on public.outfit_items (workspace_id, garment_id);

create or replace function public.set_row_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke all on function public.set_row_updated_at() from public;

create trigger app_users_set_updated_at
before update on public.app_users
for each row execute function public.set_row_updated_at();

create trigger workspaces_set_updated_at
before update on public.workspaces
for each row execute function public.set_row_updated_at();

create trigger workspace_memberships_set_updated_at
before update on public.workspace_memberships
for each row execute function public.set_row_updated_at();

create trigger garments_set_updated_at
before update on public.garments
for each row execute function public.set_row_updated_at();

create trigger assets_set_updated_at
before update on public.assets
for each row execute function public.set_row_updated_at();

create trigger outfits_set_updated_at
before update on public.outfits
for each row execute function public.set_row_updated_at();

create or replace function public.assert_workspace_has_active_owner(target_workspace_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Lock the tenant row so concurrent owner removals serialize before checking.
  perform 1
  from public.workspaces
  where id = target_workspace_id
  for update;

  if not found then
    return;
  end if;

  if not exists (
    select 1
    from public.workspace_memberships
    where workspace_id = target_workspace_id
      and role = 'owner'
      and status = 'active'
  ) then
    raise exception using
      errcode = '23514',
      message = format('workspace %s must retain an active owner', target_workspace_id),
      constraint = 'workspace_must_have_active_owner';
  end if;
end;
$$;

revoke all on function public.assert_workspace_has_active_owner(text) from public;

create or replace function public.enforce_workspace_active_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'workspaces' then
    perform public.assert_workspace_has_active_owner(new.id);
    return null;
  end if;

  if tg_op in ('UPDATE', 'DELETE') then
    perform public.assert_workspace_has_active_owner(old.workspace_id);
  end if;

  if tg_op in ('INSERT', 'UPDATE') and (
    tg_op = 'INSERT' or new.workspace_id is distinct from old.workspace_id
  ) then
    perform public.assert_workspace_has_active_owner(new.workspace_id);
  end if;

  return null;
end;
$$;

revoke all on function public.enforce_workspace_active_owner() from public;

create constraint trigger workspaces_require_active_owner
after insert on public.workspaces
deferrable initially deferred
for each row execute function public.enforce_workspace_active_owner();

create constraint trigger workspace_memberships_retain_active_owner
after insert or update or delete on public.workspace_memberships
deferrable initially deferred
for each row execute function public.enforce_workspace_active_owner();

-- The first adapter is server-only. RLS is enabled with no client policies, so
-- exposed anon/authenticated access is default-deny. A Supabase secret/service
-- role bypasses RLS; the Next.js server must still authorize and scope queries.
alter table public.app_users enable row level security;
alter table public.auth_identities enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_memberships enable row level security;
alter table public.garments enable row level security;
alter table public.assets enable row level security;
alter table public.garment_assets enable row level security;
alter table public.outfits enable row level security;
alter table public.outfit_items enable row level security;

-- Supabase projects may have explicit default grants in addition to RLS. The
-- Firebase-authenticated application does not use direct Data API access in
-- this phase, so remove those grants when the Supabase roles exist. This block
-- remains portable to plain PostgreSQL installations without those roles.
do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format(
        'revoke all privileges on table public.app_users, public.auth_identities, public.workspaces, public.workspace_memberships, public.garments, public.assets, public.garment_assets, public.outfits, public.outfit_items from %I',
        exposed_role
      );
      execute format(
        'revoke execute on function public.set_row_updated_at(), public.assert_workspace_has_active_owner(text), public.enforce_workspace_active_owner() from %I',
        exposed_role
      );
    end if;
  end loop;
end;
$$;

