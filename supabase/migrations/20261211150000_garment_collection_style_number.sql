-- For pieces from designer labels (ADR 0113): the collection a piece was shown in, kept as its year and
-- season ("2026-SS"; RE Resort/Cruise, SS, PF Pre-Fall, AW), and the maker's style number (SKU).
-- Both are optional and apart from `season`, which is when the piece is worn.

alter table public.garments add column collection text;
alter table public.garments add constraint garments_collection_check check (
  collection is null or collection ~ '^(19|20)[0-9]{2}-(RE|SS|PF|AW)$'
);

alter table public.garments add column style_number text;
alter table public.garments add constraint garments_style_number_check check (
  style_number is null or (btrim(style_number) <> '' and char_length(style_number) <= 60)
);
