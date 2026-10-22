# ADR 0047: Bags as a category, and kinds of bags and accessories

Date: 2026-10-23

## Status

Accepted by the owner on 2026-10-23 ("支援其他配件 並讓配件可以在選擇時細分 … BAG可以從ACC分出來 並且也可以細分 …
根據包包類別去判定生成該怎麼呈現", then "可以" to the proposed lists, AI-made test photos, moving bag-named
accessories, and doing bags and accessories together).

## Decisions

1. **Bags** is a category beside Accessories (Closet and Compose filters, layouts, 3D stage beside the legs).
2. **Kinds** (`garments.subcategory`, optional, checked against the category in the database):
   - Bags: tote, handbag, shoulder bag, crossbody, clutch, backpack, belt bag.
   - Accessories: hat, scarf, belt, sunglasses, necklace, gloves, other.
   The add-a-piece form shows "Kind" only for these two categories; the piece's record lets its owner set or
   change it (for pieces moved over, below).
3. **Try-on** wears one accessory, then one bag, after the shoes, each by its kind. The wording for every kind
   was tested offline with nano-banana on a dress look and a coat-and-trousers look (AI-made product photos as
   stand-ins). All twelve worked first time except the backpack (worn on the chest) until told the bag sits
   behind the body. A bag without a kind is carried like a tote; an accessory without a kind, or "other"
   (earrings, rings, watches: nowhere to wear them on the mannequin, or too small), is left out. Neither is
   tried on alone. The kind is part of the look's key, so changing it makes a new picture.
4. **Moving:** migration `20261023090000_bags_and_subcategories.sql` moves accessories named like a bag (bag,
   tote, clutch, purse, backpack…) to Bags without a kind.
5. The bare mannequin pictures (front and back) had their wrist joint seams painted out with
   nano-banana-pro (owner, same day); nothing else moved (mean difference about 1/255).

## Consequences

- One accessory per look is worn; a second accessory is shown in Compose but not on the model.
- The migration must reach the cloud before this code is pushed (the new category and column).
