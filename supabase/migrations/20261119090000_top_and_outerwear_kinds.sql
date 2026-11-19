-- Kinds of tops and outerwear (ADR 0088): a top has long or short sleeves; outerwear is a blazer or a
-- jacket; either may still be sleeveless. Optional like every kind (a coat keeps none). The new kinds are
-- laid on as tops with sleeves.

alter table public.garments drop constraint garments_subcategory_check;
alter table public.garments add constraint garments_subcategory_check check (
  subcategory is null
  or (category = 'bags' and subcategory in ('tote', 'handbag', 'shoulder', 'crossbody', 'clutch', 'backpack', 'belt-bag'))
  or (category = 'accessories' and subcategory in ('hat', 'scarf', 'belt', 'sunglasses', 'necklace', 'gloves', 'other'))
  or (category = 'bottoms' and subcategory in ('trousers', 'skirt', 'shorts'))
  or (category = 'tops' and subcategory in ('long-sleeve', 'short-sleeve', 'sleeveless'))
  or (category = 'outerwear' and subcategory in ('sleeveless', 'blazer', 'jacket'))
);
