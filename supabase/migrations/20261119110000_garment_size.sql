-- A piece's labelled size (ADR 0091): what its tag says, e.g. "M", "2", "F" (one size) or, for shoes,
-- "EU 38". Free text kept short; the app offers the common ones. Null until the member gives one.

alter table public.garments add column size text;
alter table public.garments add constraint garments_size_check check (
  size is null or char_length(size) between 1 and 20
);
