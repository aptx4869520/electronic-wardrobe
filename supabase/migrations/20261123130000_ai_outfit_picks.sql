-- The AI weather pick's picks (ADR 0103): one row each time Claude picks three looks, for the day's
-- free picks (Plus one, Pro three; points after) and so the day's pick is shown again rather than paid
-- for again. `looks` holds the piece ids and the reason the member read.
create table public.ai_outfit_picks (
  id text primary key,
  workspace_id text not null references public.workspaces (id) on delete cascade,
  day date not null,
  occasion text not null check (occasion in ('everyday', 'work', 'date', 'active')),
  cost integer not null default 0 check (cost >= 0),
  looks jsonb not null,
  created_at timestamptz not null default now()
);

create index ai_outfit_picks_day_idx on public.ai_outfit_picks (workspace_id, day, created_at desc);

-- Reached only through the server, like the other application tables: RLS on, no API grants.
alter table public.ai_outfit_picks enable row level security;

do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke all privileges on table public.ai_outfit_picks from %I', exposed_role);
    end if;
  end loop;
end;
$$;
