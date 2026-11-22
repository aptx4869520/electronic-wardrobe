-- Free record keeping (ADR 0099): when a piece was bought, packing lists for trips, and the member's
-- own wishes (things to buy, besides friends' pieces saved to the Wishlist, ADR 0045).
-- Reached only through the server, like the other application tables: RLS on, no API grants.

-- When the piece was bought, if the member knows. Spending by month uses it before the day it was added.
alter table public.garments add column purchased_on date
  check (purchased_on is null or purchased_on >= date '1900-01-01');

-- A packing list: a name, optional travel days, and the pieces to take, each ticked off when packed.
create table public.packing_lists (
  id text primary key check (btrim(id) <> ''),
  workspace_id text not null references public.workspaces (id) on delete cascade,
  name text not null check (btrim(name) <> '' and char_length(name) <= 80),
  starts_on date,
  ends_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (starts_on is null or ends_on is null or ends_on >= starts_on)
);

create index packing_lists_workspace_idx on public.packing_lists (workspace_id, created_at desc);

create table public.packing_list_items (
  list_id text not null references public.packing_lists (id) on delete cascade,
  garment_id text not null references public.garments (id) on delete cascade,
  packed boolean not null default false,
  added_at timestamptz not null default now(),
  primary key (list_id, garment_id)
);

create index packing_list_items_garment_idx on public.packing_list_items (garment_id);

-- Something the member wants: written down like a piece, with where to buy it. "Bought it" turns it
-- into a piece in the closet.
create table public.wishes (
  id text primary key check (btrim(id) <> ''),
  workspace_id text not null references public.workspaces (id) on delete cascade,
  name text not null check (btrim(name) <> '' and char_length(name) <= 120),
  category text,
  brand text check (brand is null or char_length(brand) <= 80),
  price integer check (price is null or (price >= 0 and price <= 10000000)),
  url text check (url is null or (char_length(url) <= 500 and url ~ '^https?://')),
  note text check (note is null or char_length(note) <= 280),
  created_at timestamptz not null default now()
);

create index wishes_workspace_idx on public.wishes (workspace_id, created_at desc);

alter table public.packing_lists enable row level security;
alter table public.packing_list_items enable row level security;
alter table public.wishes enable row level security;

do $$
declare
  exposed_role text;
  exposed_table text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      foreach exposed_table in array array['packing_lists', 'packing_list_items', 'wishes']
      loop
        execute format('revoke all privileges on table public.%I from %I', exposed_table, exposed_role);
      end loop;
    end if;
  end loop;
end;
$$;
