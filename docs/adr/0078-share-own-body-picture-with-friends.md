# ADR 0078: A look's own-body picture can be shared with friends, pinned

Date: 2026-11-14

## Status

Accepted by the owner on 2026-11-14 (option A, "固定在分享當下那張"). Amends ADR 0077 decision 4
(friends always see the default mannequin).

## Context

Since ADR 0077 friends see a look's picture on the default mannequin only. A look the member tried on
only on their own body shows friends its pieces and no picture. Showing the own-body picture tells
friends the member's shape, so it must be the member's choice, look by look.

## Decisions

1. **Per look, opt in.** `outfits.friend_try_on_id` (migration 20261114100000) holds the try-on picture
   friends see for the look; null keeps the default mannequin's, as before.
2. **Pinned as shared.** The ID of the picture shown when the member shares is kept. Changing the body
   later, or making another picture, does not change what friends see until the member shares again.
3. **The server picks the picture.** `shareLookPicture` takes the look and the body, finds that look's
   finished front picture in the member's workspace (`peek`, nothing is started or paid) and pins it.
   A picture ID from the browser is never trusted.
4. **Model shows the state** under the look's caption: which picture friends see, "Show friends this
   picture" (asks first: friends will see the look on your body) and "Stop sharing".
5. **Fallback.** A pinned picture that is gone (made again with Try on again, which sets the old one
   aside and removes it) falls back to the default mannequin's picture, else the pieces. Changing a
   look's pieces clears its pin, and so does deleting a piece that was in it.

## Consequences

- No extra try-ons or cost; one column.
