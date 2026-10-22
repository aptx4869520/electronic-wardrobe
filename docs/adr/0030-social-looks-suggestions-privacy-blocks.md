# ADR 0030: Friends see each other's looks, suggest looks, hide pieces, and can block

Date: 2026-10-17

## Status

Accepted by the owner on 2026-10-17 ("全都作": inbox in the header, friends' looks, suggesting
looks, per-piece privacy, new invite links and blocks). Extends ADR 0023.

## Context

The minimal friends feature let friends browse each other's pieces only. Requests were easy to
miss, the most interesting content (how a friend wears things) was not visible, friends could not
do anything together, sharing was all or nothing, and a leaked invite link could not be withdrawn.

## Decisions

1. **Inbox.** The header shows how many friend requests and suggested looks wait; the Profile menu
   answers requests in place and links to suggestions. It is read again on each page change.
2. **Friends' looks.** `/friends?user=…&view=looks` shows a friend's saved looks like Model, with the
   try-on pictures they already made. Nothing is started for a viewer, so no one spends a friend's
   try-ons; a look without a picture shows its pieces.
3. **Suggest a look.** `/friends?user=…&view=suggest` is Compose over the friend's shared pieces;
   "Send" stores a `look_suggestions` row (name, optional note, up to 8 of the friend's pieces). The
   server checks the friendship, the friend's sharing, blocks, that every piece is theirs and not
   hidden, and allows 10 unanswered suggestions per friend. The recipient saves it to their own looks
   (pieces deleted since are left out) or dismisses it.
4. **Per-piece privacy.** `garments.hidden_from_friends`, set from the piece's detail. Friends see
   neither the piece nor any look that includes it (its picture would show the piece).
5. **Invite links and blocks.** "New link" replaces the invite code, so old links stop working.
   Blocking (`user_blocks`) ends the friendship, deletes pending suggestions between the two, and
   makes each look unknown to the other (requests and invite links answer as for a stranger). Only
   the blocker can lift it.
6. Migration `20261017120000_social_features` adds the column and both tables, RLS on, no grants
   to the Supabase API roles.

## Consequences

- Friends can act on each other's wardrobes without being able to change them: suggestions are
  stored apart and only become a look when the owner saves one.
- Suggestions are not notified outside the app; the header count is the only signal.
- A blocked person is not told; to them it looks as if the member had left.

## Addendum (2026-10-22): sent looks, piece links, guide

Owner: "6. … 可以作", "5. 單品詳情頁加「Copy link」", "7. … 先寫一版".

1. **Sent looks.** Profile → Suggestions also lists "Looks you sent" (the latest 30) with their state:
   Waiting, Saved, or Not saved ("Not saved" rather than "dismissed", so the answer does not read as
   a rebuff). Read from the existing `look_suggestions.status`; no schema change.
2. **Piece links.** A piece's record has "Copy link", which copies `/piece/<id>`. The server sends
   whoever opens it to their own closet when the piece is theirs, to the owner's closet on
   `/friends` when the owner shares it with them (friendship, sharing switch, blocks, and the piece
   not hidden), to the demo closet for a demo piece, to sign-in when signed out, and to "not found"
   for anyone else, so a link never tells a stranger whose piece it is. The closet now keeps a
   friend's closet on `/friends` when a piece is opened (it used to move the address to `/closet`).
3. **Guide.** Profile → Guide answers what each page does and the friend rules, as questions that
   open. First version; to be completed when the friend features are finished.
