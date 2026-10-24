-- One style per piece, from the list or the member's own words (owner, 2026-10-24; ADR 0048
-- addendum). The column stays an array: pieces saved with up to three styles keep them, and new
-- saves write one. Known styles are stored by their key ('minimal'); others as typed, trimmed,
-- 1 to 30 characters.
create function public.garment_styles_valid(styles text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(styles) <= 3
     and coalesce(bool_and(char_length(style) between 1 and 30 and style = btrim(style)), true)
    from unnest(styles) as style
$$;

alter table public.garments drop constraint garments_styles_check;
alter table public.garments add constraint garments_styles_check check (public.garment_styles_valid(styles));

revoke all on function public.garment_styles_valid(text[]) from public;
do $$
declare
  exposed_role text;
begin
  foreach exposed_role in array array['anon', 'authenticated']
  loop
    if exists (select 1 from pg_roles where rolname = exposed_role) then
      execute format('revoke all on function public.garment_styles_valid(text[]) from %I', exposed_role);
    end if;
  end loop;
end;
$$;
