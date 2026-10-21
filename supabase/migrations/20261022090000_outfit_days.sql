-- Outfit calendar (ADR 0043): the look a member wore, or plans to wear, on each day. One look a day.
-- A day before today is what was worn; today and later is a plan. The day is the member's own
-- calendar date (no time zone), sent by their browser.
--
-- The pieces are kept as they were chosen (a snapshot), so a later change to the saved look, or
-- its deletion, does not rewrite the past. `outfit_id` remembers which saved look it came from
-- and has no foreign key for the same reason. Deleted pieces stay listed by id and show as gone.

create table public.outfit_days (
  workspace_id text not null references public.workspaces (id) on delete cascade,
  day date not null,
  garment_ids text[] not null check (cardinality(garment_ids) between 1 and 20),
  outfit_id text check (outfit_id is null or btrim(outfit_id) <> ''),
  look_name text not null check (btrim(look_name) <> '' and char_length(look_name) <= 80),
  note text check (note is null or char_length(note) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, day)
);

-- Reached only through the server, like the other application tables.
alter table public.outfit_days enable row level security;

do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke all privileges on table public.outfit_days from %I', exposed_role);
    end if;
  end loop;
end;
$$;
