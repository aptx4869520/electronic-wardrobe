# ADR 0091: The size on a piece's tag

Date: 2026-11-19

## Status

Accepted by the owner on 2026-11-19 ("新增一個欄位是 Size … 1~4 … XS~XL … 可以自行新增 … 鞋類就用 EU 尺碼";
"新增一個 F 或是 OS"; Price moved after the other details).

## Decision

1. `garments.size`: free text, 1–20 characters, null until given. Kept apart from the flat
   measurements (ADR 0052): it is what the tag says, not a measured width.
2. Offered: XS, S, M, L, XL, 1, 2, 3, 4 and F (shown "F / OS", one size) for clothes and accessories;
   EU 34–46 for shoes; any other written in. Typed sizes are tidied: a listed one takes its spelling,
   one-size words become F, a shoe's bare number becomes "EU 38.5". Bags keep no size.
3. Changing a piece between shoes and anything else, or to a bag, clears its size.
4. The add form puts Size after Brand and Price last; the record shows Size after Brand.

## Consequences

- Migration `20261119110000_garment_size.sql` adds the column (nothing existing changes).
- Checked: unit tests (tidying), local database tests, the form's lists on a temporary page. Not
  checked: signed in.
- Applied to the cloud database (ieadpsrroowrjdlgnszz) on 2026-11-19 with the owner's approval
  (`supabase db push --linked`); `migration list --linked` reads it back.

## Addendum (2026-11-19)

The owner asked for Price beside Size (replacing point 4's "Price last"). With Size shown, Brand runs
across the form and Size | Price share the next row; a bag (no Size) has Brand | Price. No field is left
alone in a row. Checked at 1280px on a removed temp page for no category, Tops and Bags.

## Addendum (2026-11-20)

The owner asked for 36, 38, 40, 42, 44, 46, 48 and 50 among the clothing sizes (extending point 2):
offered after 1–4 and before F. No migration: the column is free text. Checked by unit tests.
