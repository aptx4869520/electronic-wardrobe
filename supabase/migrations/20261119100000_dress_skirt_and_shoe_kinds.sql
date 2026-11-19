-- Kinds of dresses, skirt lengths and shoes (ADR 0089). A dress is sleeveless, short- or long-sleeved; a skirt
-- stays among bottoms, its kind now its length: mini, midi or maxi. Skirts kept so far had no length
-- and become midi (the drawing they had); the member can change it.
-- Shoes get kinds too: everyday ones and those fashion follows (sneakers to western boots).

alter table public.garments drop constraint garments_subcategory_check;

update public.garments set subcategory = 'midi-skirt' where category = 'bottoms' and subcategory = 'skirt';

alter table public.garments add constraint garments_subcategory_check check (
  subcategory is null
  or (category = 'bags' and subcategory in ('tote', 'handbag', 'shoulder', 'crossbody', 'clutch', 'backpack', 'belt-bag'))
  or (category = 'accessories' and subcategory in ('hat', 'scarf', 'belt', 'sunglasses', 'necklace', 'gloves', 'other'))
  or (category = 'bottoms' and subcategory in ('trousers', 'shorts', 'mini-skirt', 'midi-skirt', 'maxi-skirt'))
  or (category = 'tops' and subcategory in ('long-sleeve', 'short-sleeve', 'sleeveless'))
  or (category = 'outerwear' and subcategory in ('sleeveless', 'blazer', 'jacket'))
  or (category = 'dresses' and subcategory in ('sleeveless', 'short-sleeve', 'long-sleeve'))
  or (category = 'footwear' and subcategory in ('sneakers', 'loafers', 'oxfords', 'mary-janes', 'ballet-flats', 'mules', 'slingbacks', 'heels', 'sandals', 'slides', 'clogs', 'ankle-boots', 'chelsea-boots', 'knee-boots', 'western-boots', 'combat-boots'))
);
