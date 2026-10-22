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
