# ADR 0046: A Friends page, and a Profile of three sections

Date: 2026-10-22

## Status

Accepted by the owner on 2026-10-22 ("都做"). Revises ADR 0031's section list.

## Context

The Profile had seven sections mixing who the member is, settings, and social activity. Several
were thin (Privacy, Account), and Overview repeated Model's list of looks.

## Decisions

1. **`/friends`** (no `user`): friends, requests, looks friends suggested, looks you sent, the invite
   link and requests you sent, in that order (what waits for an answer first). The account menu's
   "Friends" and the waiting counts lead here. `/friends?user=…` stays a friend's closet.
2. **Profile: Overview, Settings, Guide.**
   - Overview: the bio with "Edit profile" (`/profile?edit=1` shows the form), three counts that
     lead to their pages (Pieces → Closet, Looks → Model, Friends → /friends), and the three latest
     looks with a link to all of them on Model.
   - Settings: pieces hidden from friends, blocked people, and the account (sign-out, and the demo
     import where it is switched on).
   - Guide: unchanged (ADR 0030 addendum).
3. Old links keep working: `section=friends|suggestions` go to `/friends`, `details` to the edit
   form, `privacy|account` to Settings.

## Addendum (2026-10-24): Settings as rows

Accepted by the owner ("好 照建議做"). Settings lists one row per setting, in groups: Privacy (Hidden from
friends, Blocked people, each with a count and an arrow to its own page, `?section=settings&manage=hidden|blocked`),
Account (signed in as, Log out) and, where demo import is on, Testing. Log out stays both in the header menu
and in Settings. Friends stays in the header menu (the wardrobe is the product; the menu shows a dot when
something waits). Guide groups are named "Getting around" and "Friends & privacy". Later, each needing a
schema change: default visibility for new pieces, who can send requests, deleting the account, export.

## Addendum (2026-10-24): joining, QR codes, Account details

Owner's requests. On /friends the invite's actions are icons whose names open on hover (copy link,
QR code, new link); the QR code is the invite link drawn in the browser (`qrcode` package), for a
friend's phone camera; and "Have a friend's invite?" takes a pasted invite link or bare code and opens
it. Settings → Account shows the picture (replaceable there), name, email, how the member signs in
(Firebase's sign_in_provider) and, for password accounts, Change password, which has Firebase mail
a link. The Calendar's month title opens a year-and-months picker.

## Addendum (2026-10-24): /friends as a hub

Accepted by the owner ("好 照這個方向做"). Friends' content stays on /friends, not in Settings (Settings
changes how things work; this is what friends do). In order: Waiting for you (friend requests and
suggested looks, with a count), Your friends (a card each: picture, whether they share, Closet / Looks /
Suggest a look, the "Can see my wardrobe" switch, Remove and Block, Remove now asks first), Saved from
friends (the newest six of the Wishlist; the whole list stays in Closet → Wishlist, so it is kept in one
place), You sent (friend requests and looks with their status), and Add a friend last.
Add a friend writes the link out in a light box with a small copy button inside (a tick once copied;
where the clipboard is refused the link is selected for ⌘C), with QR code and New link as outlined icons
beside it; nothing there is filled black. New link has a blank-sheet icon and asks first. It does not copy
the new link by itself: making one breaks the link friends already hold, and writing to the clipboard
unasked is a side effect the member did not choose.

## Addendum (2026-10-24): room for many friends

Owner's request: the page must stay tidy with many friends and many saved pieces. /friends keeps a
fixed size: Waiting for you shows three (See all), Your friends a row of up to eight faces (All N /
Manage), Saved from friends six (See all → Closet → Wishlist), You sent three (See all). The whole lists
are pages of their own, not pop-up lists (searchable, linkable, the back button works):
`/friends?list=friends` (search, one compact row a friend, Manage opens the sharing switch, Remove and
Block) and `/friends?list=inbox` (what waits and what was sent). The Wishlist filters by friend. Friends
are still loaded whole and searched in the browser; past a few hundred, page them on the server.
Supersedes the friend cards and the written-out invite link of the hub addendum above.

## Addendum (2026-10-24): a friend's wardrobe says whose it is

Chosen by the owner (option A of three: "好 做A"). A friend's Closet, Looks and Suggest keep using the
member's own components, framed for a visitor: a bar under the site header on every view (a "Visiting"
tag, their picture and name, the three views, and a way back to My closet) that stays in place while
scrolling, and on Closet a card with their picture, bio, piece and look counts, whether sharing goes
both ways, and Suggest a look. The floating "X's wardrobe · Back to friends" line is gone. A separate
design for friends' pages (option C) was not taken, as the pieces and looks work the same either way;
opening on a friend's chosen looks first (option B) is left for after the midterm.

## Addendum (2026-10-24, later): visiting replaces the site header; hub sections as cards

Supersedes the card of the addendum above. The owner asked that a friend's pages show their pieces
straight away and not carry the site's own navigation ("進到朋友頁面是否上方的導覽列表隱藏"). While
visiting, the site header is hidden (CSS `:has([data-visiting])` in the app shell, so the header needs no
knowledge of friends) and the friend's bar takes its place: back to My closet, Visiting, picture and
name, counts and sharing (wide screens only), Grid/Circle on Closet (the toggle prefers the bar's slot),
and the three views. The view fills the rest of the screen; before this, a friend's Closet had no height
to fill and showed nothing. On the hub each section is its own soft card, and "See all"/"Manage" are
round arrow buttons whose words open on hover; "Guide" stays a word in the intro sentence.
The top bar now also runs for work no link press announces (router.push, server actions): components
report React's pending flag (`useReportBusy`), so it ends when the work does.
Later the same day (owner): the Visiting tag and the sharing chip were dropped from the bar (the hidden
site header already says this is someone else's), and a friend's closet opens as a grid.

## Addendum (2026-10-24, evening): one read per visit, views switch in the browser

Chosen by the owner (A+D). Closet, Looks and Suggest used to be three server renders of the same data:
each press re-checked the friendship and re-read and re-signed the friend's whole wardrobe. Now the
friend's wardrobe is read once (`FriendVisit` in `src/app/friends/page.tsx`, inside a Suspense keyed on
the friend, whose outline shows while it loads) and `VisitFrame` switches the three views in the
browser, moving the address with `history.pushState` so Back, Forward, reloads and shared links still
land on the right view. Hiding the site header moved from CSS `:has([data-visiting])` to
`<html data-visiting>` set by an effect: Next 16 keeps a page just left in the document inside a hidden
`<Activity>`, so the `:has()` test kept the header hidden after leaving a friend (fixed); the Grid/Circle
slot now comes through React context for the same reason. The top bar's history announcement waits for
a microtask, since Next writes the address from a useInsertionEffect.
