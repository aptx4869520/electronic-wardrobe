# ADR 0023: Mutual friends with per-friend wardrobe sharing

Date: 2026-10-16

## Status

Accepted by the owner on 2026-10-16 from proposal 0001 (docs/proposals/0001-friends.md): mutual
friends, wardrobes shared with friends by default, switchable per friend, a minimal version for
the midterm.

## Context

The teacher noted that how a friendship is confirmed was undefined. Wardrobes are personal, and the
planned collaborative styling (phase 4) needs trust, so a one-way follow does not fit.

## Decisions

1. A friendship exists only when the person invited accepts. Requests come from an invite link
   (`/invite?code=<code>`, one random code per member) for now; asking someone who already asked you
   accepts. Declining, cancelling and ending a friendship delete the row.
2. Each side of a friendship has its own sharing flag, on by default: "can see my wardrobe" is
   switched per friend on the profile and affects only that side.
3. A friend's wardrobe (`/friends?user=<id>`) is read-only. The server checks the friendship and the
   friend's flag first and then reads through the list and image-URL reads only. Anything the member
   may not see is a 404, so nobody can probe which members exist.
4. Schema: `app_users.invite_code` and `public.friendships` (one row per pair via a unique index on
   the ordered pair, RLS on, no grants to the Supabase API roles).

## Consequences

- Minimal version: no username search, no cooldown after a decline, no notifications, and no
  global private/public setting; these are final-term work with collaborative styling.
- The migration must be applied to the cloud database before the profile shows friends; until
  then the profile hides the panel and the new pages report the wardrobe as unavailable.
