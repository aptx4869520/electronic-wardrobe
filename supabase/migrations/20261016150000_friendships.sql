-- Friends (ADR 0023): mutual friendships confirmed by the person invited, and per-friend wardrobe
-- sharing. A declined or cancelled request is deleted, not kept.

alter table public.app_users
  add column invite_code text,
  add constraint app_users_invite_code_format
    check (invite_code is null or invite_code ~ '^[A-Za-z0-9_-]{16,64}$');

create unique index app_users_invite_code_key
  on public.app_users (invite_code)
  where invite_code is not null;

create table public.friendships (
  id text primary key check (btrim(id) <> ''),
  requester_id text not null references public.app_users (id) on delete cascade,
  addressee_id text not null references public.app_users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  -- Each side decides whether the other may see their wardrobe; friends share by default.
  requester_shares boolean not null default true,
  addressee_shares boolean not null default true,
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint friendships_not_self check (requester_id <> addressee_id),
  constraint friendships_responded_when_accepted
    check ((status = 'accepted') = (responded_at is not null))
);

-- One relationship per pair, whoever asked first.
create unique index friendships_pair_key
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index friendships_addressee_idx on public.friendships (addressee_id, status);
create index friendships_requester_idx on public.friendships (requester_id, status);

-- Like the other application tables, friendships are reached only through the server: RLS on, and
-- no grants to the Supabase API roles where they exist (portable to plain PostgreSQL).
alter table public.friendships enable row level security;

do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke all privileges on table public.friendships from %I', exposed_role);
    end if;
  end loop;
end;
$$;
