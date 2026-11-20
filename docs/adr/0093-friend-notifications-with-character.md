# ADR 0093: Friend notifications show who sent them, with their pixel character

Date: 2026-11-21

## Status

Accepted by the owner on 2026-11-21 ("收到好友通知時可以看到名稱和這個Q版的替身"; then "ＡＢＣ都做 且頭肩裁切
Ｂ要考慮到不要破壞漢堡選單").

## Context

A friend request or a look a friend suggests (ADR 0030) showed up only as a red dot on the header menu
and a line such as "1 request"; the friends page listed requests by name with no picture. Nothing told
a member who it was from until they went looking, and nothing appeared while they were elsewhere. Each
member can now have a pixel character (ADR 0092), served to signed-in members like their picture.

## Decision

1. A face for the sender (`FriendFace`): the head and shoulders of their pixel character, else their
   picture, else the first letter of their name. The sprite is scaled down to fill the box (84px tall in
   a 56px box, 42px in a 24px box) and smoothed, so small details such as a two-pixel eye survive.
2. A. The friends page's "waiting" rows (requests and suggested looks) start with that face (56px).
3. B. The header menu's waiting items show the newest sender's face (24px) and name: "Mina wants to be
   friends", "Mina and 2 more want to be friends", "A look from Ben". They stay pills in the same strip,
   so the menu button, the strip and its other links are unchanged.
4. C. A pop-up under the header, at the right, on any page: the face, "Mina wants to be friends" or
   "Ben sent you a look", how many more are waiting, "View" (to /friends) and a close button. It goes by
   itself after 8 seconds. Opening the menu closes it, since the menu opens in the same place and shows
   the same items.
5. How C knows what is new: the header reads the inbox on every page change, every 60 seconds while the
   page is visible, and when the member comes back to the tab. What it has announced is kept in this
   browser (`localStorage`, `wardrobe:inbox-seen`); the first time a browser looks, what is already
   waiting counts as known, and on the friends page nothing pops up. No new table or column.
6. The queries that list requests and suggestions also read the sender's `character_url` (and, for
   suggestions, `avatar_url`). Access is unchanged: a requester's character is visible to the person
   they asked, as their picture already was.

## Consequences

- No migration. The inbox query runs once a minute per open, visible, signed-in tab.
- A member on two devices may see the same notice on each; a private window sees notices again.
- A real push (a notice when no tab is open) is not part of this.
- Checked: unit tests for which notice to show; the friend repository's database tests (request and
  suggestion carry the sender's character); the faces, menu pills, pop-up (shown, closed, gone by itself)
  and waiting rows on a removed temp page at 375px and 1280px with two sprites from the ADR 0092 trial.
  Not checked: a signed-in run with real friends on Preview.
