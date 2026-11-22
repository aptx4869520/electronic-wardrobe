-- Saved pixel characters (ADR 0098): every character a member made, so they can switch between them.
-- The one in use stays where it always was (`characters/<user>.png`, app_users.character_url), so
-- friends and every other reader are unchanged; each saved one has its own file under
-- `characters/<user>/<id>.png`, seen only by its owner. Seven are kept free; `character_slots` counts
-- the extra places a member bought (one point each, for good). Nothing is deleted without the member.
-- Reached only through the server, like the other application tables: RLS on, no API grants.

create table public.member_characters (
  id text primary key check (btrim(id) <> ''),
  app_user_id text not null references public.app_users (id) on delete cascade,
  object_key text not null check (btrim(object_key) <> ''),
  -- The look it was drawn in; null for a character made before this table existed.
  style text check (style is null or style in ('chibi', 'pose')),
  -- A short hash of the picture, so its address changes when the picture does.
  version text not null check (btrim(version) <> ''),
  created_at timestamptz not null default now()
);

create index member_characters_user_idx on public.member_characters (app_user_id, created_at desc);

alter table public.app_users add column character_id text references public.member_characters (id) on delete set null;
alter table public.app_users add column character_slots integer not null default 0 check (character_slots >= 0);

alter table public.member_characters enable row level security;

do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke all privileges on table public.member_characters from %I', exposed_role);
    end if;
  end loop;
end;
$$;
