# ADR 0037: Looks can be deleted, and a piece in looks can be deleted with them

Date: 2026-10-20

## Status

Accepted by the owner on 2026-10-20 ("沒有辦法或沒地方刪除儲存的LOOK 也導致沒辦法刪除單品").

## Context

A saved look could not be deleted anywhere, and a piece used by a look could not be deleted
(`outfit_items` restricts the garment). The only way out was a dead end.

## Decisions

1. Model is where saved looks are managed: a member's look has "Delete look", asked once
   ("Delete this look" / "Keep"). The pieces stay in the wardrobe.
2. Deleting a piece first lists the saved looks it is in; confirming takes it out of them in the
   same transaction and deletes any look left empty. Done in the application, no schema change:
   the restricting foreign key still guards against deleting a piece any other way.
3. Model's button is "Open in Compose" and opens that look there (`/outfits?look=<id>`). Saving in
   Compose still creates a new look; updating a look in place is left for after the midterm.
4. Compose's Saved looks menu names the look on screen ("Name", or "Name (edited)" once changed)
   and draws its own arrow, inset from the edge.

## Consequences

- Kept try-on pictures of a deleted look stay stored under its pieces and are reused if the same
  pieces are composed again.

## Addendum, 2026-10-20: where a look is deleted

"Delete look" sat beside "Open in Compose" and "Copy link", looking as harmless as they are. Now:

1. Model: a × in the corner of each saved look's card (on hover; always, faintly, on touch). The
   card itself asks ("Delete “name”?" Delete / Keep). The action row keeps only Open and Copy link.
2. Compose: while a saved look is on screen, a bin sits left of the Saved looks menu's arrow (a bin,
   not a ×, which in a menu reads as "clear the choice"). The menu's box turns into the question;
   after deleting, the pieces stay on screen, ready to be saved again.
