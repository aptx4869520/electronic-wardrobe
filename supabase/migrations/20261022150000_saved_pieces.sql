-- Saved pieces (ADR 0045): a friend's piece a member keeps in their Wishlist. It is a reference,
-- not a copy: deleting the piece removes it here, and while the owner hides it, stops sharing or
-- either blocks the other, it is simply not shown (the server checks that on every read).
create table public.saved_pieces (
  app_user_id text not null references public.app_users (id) on delete cascade,
  garment_id text not null references public.garments (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (app_user_id, garment_id)
);

create index saved_pieces_garment_idx on public.saved_pieces (garment_id);

-- Reached only through the server, like the other application tables.
alter table public.saved_pieces enable row level security;

do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke all privileges on table public.saved_pieces from %I', exposed_role);
    end if;
  end loop;
end;
$$;
