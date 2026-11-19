# ADR 0089: Dress sleeves, skirt lengths and shoe kinds

Date: 2026-11-19

## Status

Accepted by the owner on 2026-11-19 ("洋裝分類", "skirt … 分成 mini midi maxi", chose to keep skirts
among bottoms over a category of their own; "也給 shoe 有一些市面上常見的分類 … 時尚族群"; "footwear 改名為 shoes").

## Decision

1. Dresses: `sleeveless`, `short-sleeve`, `long-sleeve`. A sleeveless dress keeps shoulder, chest and
   length (`sleeveless-dress`); any other dress may add its sleeve. The drawing follows the sleeves.
2. Skirts stay a kind of bottoms, the kind now their length: `mini-skirt`, `midi-skirt`, `maxi-skirt`, all
   laid on as a skirt. A category of their own was set aside: about fifteen places treat bottoms as the
   lower half (try-on regions, outfit conflicts with dresses, outfit completeness, 3D tiers, model slots,
   masks), so the move would be costly and easy to get wrong for no change in behaviour.
3. Existing `skirt` rows become `midi-skirt` in the migration (the drawing they had).
4. Shoes (stored as `footwear`, now shown as "Shoes"): sixteen optional kinds, everyday and fashion ones,
   from sneakers to western boots. They name the pair only; the try-on reads the photo.
5. The jacket drawing is a bomber (ribbed collar, cuffs and band, sleeve pocket).
6. Migration `20261119100000_dress_skirt_and_shoe_kinds.sql` widens `garments_subcategory_check`.

## Consequences

- Checked: unit tests, local database tests, the skirt→midi move in a rolled-back transaction, drawings
  and the form's kind lists on a temporary page; the migration applied to the cloud database with the
  owner's approval the same day. Not checked: signed in.
