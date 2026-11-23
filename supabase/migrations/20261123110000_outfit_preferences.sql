-- How the member likes to be dressed (owner, 2026-11-23), read by the weather outfit and its AI pick:
-- feeling the cold or the heat, how they get about, layers or single pieces, the styles they like,
-- favourites or rotation, and their own words to the AI (like a short memory). One row per personal
-- workspace; nothing here until they answer or save.
create table public.outfit_preferences (
  workspace_id text primary key references public.workspaces (id) on delete cascade,
  sensitivity text check (sensitivity is null or sensitivity in ('cold', 'normal', 'warm')),
  commute text check (commute is null or commute in ('scooter', 'transit', 'walk', 'car')),
  layering text check (layering is null or layering in ('layers', 'single')),
  styles text[] not null default '{}' check (cardinality(styles) <= 8),
  rotation text check (rotation is null or rotation in ('favourites', 'rotate')),
  notes text check (notes is null or char_length(notes) <= 500),
  updated_at timestamptz not null default now()
);

-- Reached only through the server, like the other application tables: RLS on, no API grants.
alter table public.outfit_preferences enable row level security;

do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke all privileges on table public.outfit_preferences from %I', exposed_role);
    end if;
  end loop;
end;
$$;
