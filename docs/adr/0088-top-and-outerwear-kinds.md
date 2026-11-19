# ADR 0088: Long and short sleeves for tops; blazers and jackets for outerwear

Date: 2026-11-19

## Status

Accepted by the owner on 2026-11-19 ("加西裝外套 和 夾克"; "TOP 也新增 長和短袖 … 就是袖長差別").

## Decision

1. New optional kinds: tops `long-sleeve` and `short-sleeve` (besides `sleeveless`); outerwear `blazer`
   and `jacket` (besides `sleeveless`). Outerwear with no kind is drawn as a coat; a top with no kind as
   a long-sleeved shirt.
2. They keep the same sizes as any top with sleeves (shoulder, length; sleeve, chest) and are laid on
   as tops (`layeringKindOf` gives `top`); only the measuring drawing differs (`topCutOf`): a short
   sleeve is the shirt with shorter sleeves and arrow; a blazer has a notched lapel, two buttons, flap
   pockets and buttoned vents; a jacket a stand collar, a zip, welt pockets and ribbing.
3. Migration `20261119090000_top_and_outerwear_kinds.sql` widens `garments_subcategory_check`.

## Consequences

- The cloud database needs the migration before the new kinds can be saved; until then choosing one
  fails as an unsaved change. Applied and tested on the local database only (owner approval pending).
- Checked: unit tests, local database tests (new kinds kept, a blazer top refused), drawings on a
  temporary page. Not checked: signed in, the cloud database.
