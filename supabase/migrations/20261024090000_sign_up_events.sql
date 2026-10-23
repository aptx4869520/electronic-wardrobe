-- New accounts per network address (ADR 0051): one row each time a sign-in creates an account, so
-- the server can turn away an address that creates too many in a short time. The address is kept
-- only as a keyed hash, and rows older than a day are deleted as new ones arrive.
create table public.sign_up_events (
  address_hash text not null,
  created_at timestamptz not null default now()
);

create index sign_up_events_address_idx on public.sign_up_events (address_hash, created_at);
create index sign_up_events_created_idx on public.sign_up_events (created_at);

-- Reached only through the server, like the other application tables.
alter table public.sign_up_events enable row level security;

do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke all privileges on table public.sign_up_events from %I', exposed_role);
    end if;
  end loop;
end;
$$;
