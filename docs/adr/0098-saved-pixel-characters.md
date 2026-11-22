# ADR 0098: Saved pixel characters

Date: 2026-11-22

## Status

Accepted by the owner on 2026-11-22 ("同意，開始做 Q 圖歷史 但不直接刪除 可以另外建置一個付費機制可以用很低的點數來保存超過的Ｑ圖";
price: "每多一格 1 點，永久").

## Context

A member had one pixel character (ADR 0092): making a new one replaced the old, file and all. The owner
wants every character kept so a member can switch between them, shown in the empty right side of the
character card.

## Decision

1. Each new character is saved in its own file, `characters/<user>/<id>.png`, with a row in
   `member_characters` (look, a picture hash for its address, when). The one in use is also copied to
   the usual place, `characters/<user>.png` with `app_users.character_url`, so friends and every other
   reader are unchanged; `app_users.character_id` says which saved one it is.
2. Saved characters are seen only by their owner (`/api/character/<user>/saved/<id>` refuses anyone else).
3. Seven places are free. Nothing saved is ever deleted for a new one: with every place taken, making
   a character answers "full" before anything is charged, and the member deletes one or buys one more
   place for `POINT_COST.characterSlot` (1 point), kept for good (`app_users.character_slots`). Members
   who are never charged have no limit.
4. Deleting asks once more. Deleting the one in use puts the newest remaining one in use, or none.
5. A character made before this is adopted as the first saved one the first time the list is read.

## Consequences

- One more file per character in Storage; a member who buys many places keeps many files.
- Migration `20261122090000_member_character_history.sql` must be applied to the cloud before this code
  runs there; until then making a character fails before charging, and the saved list is empty.
