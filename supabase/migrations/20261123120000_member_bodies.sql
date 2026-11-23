-- Bodies a member keeps by name (ADR 0103): Pro keeps up to five, others one, checked by the app
-- (TIER_LIMITS.bodies). The body in use stays on workspaces.body; choosing a kept one copies it there.
create table public.member_bodies (
  id text primary key,
  workspace_id text not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  body jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, name)
);

create index member_bodies_workspace_idx on public.member_bodies (workspace_id, created_at);

-- Reached only through the server, like the other application tables: RLS on, no API grants.
alter table public.member_bodies enable row level security;

do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke all privileges on table public.member_bodies from %I', exposed_role);
    end if;
  end loop;
end;
$$;
