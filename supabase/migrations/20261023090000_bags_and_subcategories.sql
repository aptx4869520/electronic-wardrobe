-- Bags and sub-categories (ADR 0047). Bags become a category of their own beside accessories, and both
-- can name what kind of bag or accessory a piece is; the try-on shows each kind the way it is worn.
-- A sub-category is optional and belongs to its category only.

alter table public.garments drop constraint garments_category_check;
alter table public.garments add constraint garments_category_check check (
  category in ('outerwear', 'tops', 'bottoms', 'dresses', 'footwear', 'bags', 'accessories')
);

alter table public.garments add column subcategory text;
alter table public.garments add constraint garments_subcategory_check check (
  subcategory is null
  or (category = 'bags' and subcategory in ('tote', 'handbag', 'shoulder', 'crossbody', 'clutch', 'backpack', 'belt-bag'))
  or (category = 'accessories' and subcategory in ('hat', 'scarf', 'belt', 'sunglasses', 'necklace', 'gloves', 'other'))
);

-- Accessories named like a bag move to bags; the kind is left for the member to choose.
update public.garments
   set category = 'bags'
 where category = 'accessories'
   and name ~* '\m(bag|tote|clutch|purse|handbag|backpack|satchel|crossbody|shopper|pouch|hobo|bucket)s?\M';
