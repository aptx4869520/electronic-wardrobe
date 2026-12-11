# ADR 0113: A piece's collection and style number

Status: accepted (owner, 2026-12-11).

## Why
Designer pieces are known by the season they were shown in (the tag says SS26) and by a style number. Neither had a place:
`season` is when a piece is worn and feeds the outfit picks.

## Decision
- `garments.collection` holds `2026-SS` (year, then RE, SS, PF or AW), so it sorts by time; `garments.style_number` holds up to 60 characters. Both may be empty. Migration `20261211150000`.
- Shown season first, `SS26`: the order of the wholesale and retail documents and the press we looked at (Zalando partner documents, Fastmag, FashionUnited, Hypebeast, Taipei Fashion Week). There is no formal standard, and Japanese and Korean media often write `26SS`.
- Typed freely and tidied on leaving the field: `26ss`, `fw21`, `2005 AW` and `cruise 24` are all read (`collection.ts`). Half-read words are refused, not guessed.
- The closet's search finds a piece by `SS26`, `26SS`, the year, or its style number.
- A piece with a collection wears a neck label on its record: maker and code on woven tape sewn over the panel's top edge (owner chose 2 of [neck-label-samples.html](../proposals/neck-label-samples.html), with a finer seam and a panel that has some thickness). Its owner still changes both in the rows below; others read them on the label only.
- The closet's filter rail lists the collections on a line, newest first, further apart where years are missing. It is there only when a piece has one, and combines with the category (`?collection=2026-SS`).

## Consequences
The repository selects both columns: the migration must reach a database before this code is deployed to it.
