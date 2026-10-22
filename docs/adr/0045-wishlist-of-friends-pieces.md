# ADR 0045: Wishlist — friends' pieces a member saves

Date: 2026-10-22

## Status

Accepted by the owner on 2026-10-22 ("都做", after comparing a page of its own, a Profile section
and a Closet switch; and saving versus liking).

## Context

The course brief asks that members can keep or like each other's clothes. Liking a piece mostly
tells its owner a number, which means little among a few friends and adds social pressure;
saving it serves the member themselves and fits the wardrobe (something to want, and later to
compose with what they own).

## Decisions

1. **Save, not like.** A friend's piece has "Save" on its record (heart, filled once saved). There
   are no like counts.
2. **Where it lives: the Closet.** A member's closet has a switch, "Mine | Wishlist"
   (`/closet?view=wishlist`), not a fifth navigation tab or a Profile section. The Wishlist lists the
   saved pieces with whose they are; a piece opens in its owner's closet (`/piece/<id>`); the heart
   takes it off.
3. **A reference, not a copy.** Table `saved_pieces (app_user_id, garment_id)` (migration
   `20261022150000_saved_pieces.sql`, RLS on, no API grants). Deleting the piece removes the row.
   While the owner hides the piece, stops sharing with the member, or either blocks the other, the
   row stays but the piece is not shown; the server applies the friend-closet rule on every read and
   on saving.
4. Photos are signed through the owner's workspace, after that check.

## Consequences

- Composing saved pieces with one's own (Compose) is not done yet.
- The migration must reach the cloud before the code that reads it is pushed.
