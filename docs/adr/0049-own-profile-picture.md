# ADR 0049: Members can replace their profile picture

Date: 2026-10-23

## Status

Accepted: the owner asked that hovering the picture in Edit profile dim it and show a + to change it, and
that the line "Your picture comes from your Google account" go.

## Decisions

1. **No schema change.** `app_users.avatar_url` keeps holding an address. A chosen picture replaces it with
   `/api/avatar/<app user id>?v=<12 hex of its SHA-256>`; the sign-in account's picture is only written when
   the account is created, so signing in again does not undo the choice.
2. **Stored in the private `garment-images` bucket** at `avatars/<app user id>.webp` (one per member,
   overwritten). The browser shrinks the photo to a 1024 px JPEG first (phone photos exceed the 1 MB server
   action limit); the server makes the kept picture with sharp: turned upright, a 384 px square crop from
   the middle, WebP. Whatever sharp cannot read is refused.
3. **`GET /api/avatar/[userId]` serves it to signed-in members only** (friends' lists, invites and the
   profile all read `avatar_url` as it is). The versioned address lets the browser keep it
   (`private, max-age=31536000, immutable`).
4. It saves as soon as a file is chosen, apart from the form's Save.

## Consequences

- A signed-in member who learns another member's id can load that member's picture, as with a Google picture
  address. There is no way yet to go back to the sign-in account's picture or remove it.
- Each picture view goes through a function (read from storage); fine at this size, a public or CDN-backed
  bucket is the step up if it grows.
