-- Social features (ADR 0030): pieces kept from friends, looks friends suggest, and blocks.

-- A member can keep single pieces out of what friends see. Friends also do not see a saved look
-- or try-on picture that includes such a piece.
alter table public.garments
  add column hidden_from_friends boolean not null default false;

-- A look one friend puts together from the other's shared wardrobe and sends them. The garments
-- belong to the recipient's workspace; accepting saves the look there, dismissing ends it.
create table public.look_suggestions (
  id text primary key check (btrim(id) <> ''),
  from_user_id text not null references public.app_users (id) on delete cascade,
  to_user_id text not null references public.app_users (id) on delete cascade,
  name text not null check (btrim(name) <> '' and char_length(name) <= 80),
  note text check (note is null or char_length(note) <= 280),
  garment_ids text[] not null check (cardinality(garment_ids) between 1 and 8),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'dismissed')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint look_suggestions_not_self check (from_user_id <> to_user_id),
  constraint look_suggestions_responded check ((status = 'pending') = (responded_at is null))
);

create index look_suggestions_inbox_idx on public.look_suggestions (to_user_id, status, created_at desc);
create index look_suggestions_sent_idx on public.look_suggestions (from_user_id, created_at);

-- A member who blocks another ends any friendship between them, and neither can ask the other again
-- (the blocked person is not told). Only the blocker can lift it.
create table public.user_blocks (
  blocker_id text not null references public.app_users (id) on delete cascade,
  blocked_id text not null references public.app_users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

create index user_blocks_blocked_idx on public.user_blocks (blocked_id);

-- Reached only through the server, like the other application tables.
alter table public.look_suggestions enable row level security;
alter table public.user_blocks enable row level security;

do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke all privileges on table public.look_suggestions from %I', exposed_role);
      execute format('revoke all privileges on table public.user_blocks from %I', exposed_role);
    end if;
  end loop;
end;
$$;
