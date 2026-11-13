-- Which wardrobe pieces a photo try-on wore (ADR 0072), so the Photos page can name them.
--   null      : not recorded (pictures made before this column, and mannequin try-ons)
--   '{}'      : an uploaded product photo, not a wardrobe piece
--   {ids...}  : the garment ids, in the order they were put on
-- Ids are not foreign keys: a picture outlives a deleted piece, whose name is then simply not shown.
-- Additive and nullable: existing rows and the running app are unaffected. To revert, drop the column.

alter table public.try_on_looks
  add column garment_ids text[]
  check (garment_ids is null or cardinality(garment_ids) <= 8);
