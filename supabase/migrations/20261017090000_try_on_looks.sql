-- Member try-on pictures (ADR 0026): a look is dressed on the display mannequin only when a member
-- asks, one AI step at a time, and the finished picture is kept and reused. `look_key` names the
-- garments and the exact images they were dressed from, so a replaced photo makes a new picture.

create table public.try_on_looks (
  id text primary key check (btrim(id) <> ''),
  workspace_id text not null references public.workspaces (id) on delete cascade,
  look_key text not null check (btrim(look_key) <> ''),
  status text not null default 'processing' check (status in ('processing', 'ready', 'failed')),
  -- Index of the step being run (dressing order, then the cutout); see try-on-plan.ts.
  step integer not null default 0 check (step >= 0),
  prediction_id text,
  -- The picture the current step started from (an intermediate step) or the finished cutout.
  storage_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint try_on_looks_ready_has_picture check (status <> 'ready' or storage_key is not null)
);

create unique index try_on_looks_look_key on public.try_on_looks (workspace_id, look_key);
-- The daily limit counts a member's recent requests.
create index try_on_looks_recent_idx on public.try_on_looks (workspace_id, created_at);

-- Reached only through the server, like the other application tables.
alter table public.try_on_looks enable row level security;

do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke all privileges on table public.try_on_looks from %I', exposed_role);
    end if;
  end loop;
end;
$$;
