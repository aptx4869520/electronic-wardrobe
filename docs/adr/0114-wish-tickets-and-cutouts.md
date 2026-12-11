# ADR 0114: Wishes as order tickets, with the picture cut out

Status: accepted (owner, 2026-12-12).

## Why
The wishes were plain cards and their pictures sat in a white frame, unlike the closet's pieces. The owner asked for something like a kitchen's printed order and chose A (tickets on a rail) with E's stub that tears off, and a cutout picture, from [wish-ticket-samples.html](../proposals/wish-ticket-samples.html).

## Decision
- A wish is a ticket hanging from a rail: number, day, picture, name, note as `＊`, and a stub with the price and the actions. "Bought it" tears the stub off once the piece has been made, then opens the piece. A wish just written down prints.
- The number is four digits taken from the wish's ID, so it does not change when other wishes go. It is decoration and hidden from screen readers.
- The paper stays light in the dark theme; what is printed on it uses `--color-ticket-ink`.
- The photo is saved and shown first; its cutout replaces it when ready. Same remover as the closet's photos (ADR 0011), free to the member.
- No new column: the photo and the cutout are kept beside the shown picture (`<wish>-photo.webp`, `<wish>-cutout.webp`), and the address says which is shown (`&cut=1` or `&cut=0`). The shown one is copied to the wish's own key, which the try-on reads.
- A cut that fails keeps the photo and says so. Either way the member can switch between the two; older pictures can be cut out the same way.
- `POST /api/wish-image/<id>` rather than a server action: those run one at a time and a cut takes seconds.

## Consequences
Every new picture is one paid call to the remover, with no daily limit of its own (the closet's photos have one).
