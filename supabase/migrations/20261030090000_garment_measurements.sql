-- A piece's flat sizes, and the kinds the try-on lays on the mannequin by code (ADR 0052).
--
-- measurements: sizes in cm as the shop lists them, e.g. {"shoulder": 48, "length": 88.5}. The app
-- checks the keys and ranges per kind; the database only keeps it an object, so a new size is a code
-- change. Null until the member enters any.
--
-- Kinds: trousers, skirts and shorts among bottoms, and sleeveless among tops and outerwear (a vest),
-- so the try-on knows how to lay each one. Optional like the kinds of bags and accessories (ADR 0047).

alter table public.garments add column measurements jsonb;
alter table public.garments add constraint garments_measurements_check check (
  measurements is null or jsonb_typeof(measurements) = 'object'
);

alter table public.garments drop constraint garments_subcategory_check;
alter table public.garments add constraint garments_subcategory_check check (
  subcategory is null
  or (category = 'bags' and subcategory in ('tote', 'handbag', 'shoulder', 'crossbody', 'clutch', 'backpack', 'belt-bag'))
  or (category = 'accessories' and subcategory in ('hat', 'scarf', 'belt', 'sunglasses', 'necklace', 'gloves', 'other'))
  or (category = 'bottoms' and subcategory in ('trousers', 'skirt', 'shorts'))
  or (category in ('tops', 'outerwear') and subcategory = 'sleeveless')
);
