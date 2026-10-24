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

## Addendum (2026-10-24): short friend codes

Accepted by the owner ("兩個都照建議做"). Each account has one friend code of eight characters from
2-9 and A-Z without I and O (about a trillion codes), shown as K7QM-2XPA and typed in any case, with or
without the dash. The invite link and QR code carry the same code (`/invite?code=K7QM2XPA`). The code
stays with the account; resetting it moved from the Friends page to Settings → Privacy → Friend code,
for when it has spread further than wanted. A fixed code that leaks only lets people send a request,
which still needs accepting, and blocks still apply. @username was not used: it is optional, can change
and is easy to guess. Migration `20261024150000_short_friend_codes` clears the old long codes (links
shared before then stop working) and checks the new format; codes are made when first asked for.

## Addendum (2026-10-24): code first

Accepted by the owner ("照你建議改成以代碼為主"). The Friends page asks only for a code: the field is
sized for one, with K7QM-2XPA as the example, and a pasted link still works without being mentioned.
Copy puts just the code on the clipboard; the QR code is the way to share the link. An /invite with a
code nobody has (or a blocked person's) says so on the page instead of showing "not found".

## Addendum (2026-10-24): friends at once by QR code, and by code when allowed

Chosen by the owner ("直接作C和D"), replacing "a friendship becomes real when the person invited
accepts" for two cases. Scanning someone's QR code makes you friends as soon as you press Add: the code
carries a pass (`app_users.qr_pass`, 22 random characters) that works for ten minutes and renews itself
while the QR code is on screen, so being there in person counts as consent while a screenshot that
travels further soon falls back to a request. Typing a code still sends a request, unless its owner
turned on Settings → Privacy → "Add by code without asking" (`friend_code_auto_accept`, off by
default): a fixed code can spread, and friendship opens the wardrobe. Whether an invite is instant is
decided on the server from the code and pass alone (`addFriendByInvite`); blocks still win, and a pass
works only with its owner's code. The invite page says beforehand which of the two will happen.
Migration `20261024170000_friend_code_auto_accept_and_qr_pass` adds the columns.
