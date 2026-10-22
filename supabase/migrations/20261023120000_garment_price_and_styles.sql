-- Price and style for the wardrobe dashboard (ADR 0048). Both optional and set by the member.
-- The price is what the piece cost, in whole New Taiwan dollars (one currency for now); with the
-- calendar's worn days it gives the cost per wear. Styles are up to three tags from a fixed list.
alter table public.garments
  add column purchase_price integer check (purchase_price is null or purchase_price between 0 and 10000000),
  add column styles text[] not null default '{}' check (
    cardinality(styles) <= 3
    and styles <@ array['minimal', 'avant-garde', 'formal', 'casual', 'street', 'vintage', 'sporty', 'romantic']::text[]
  );
