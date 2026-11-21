# ADR 0097: Administrators and the members list

Date: 2026-11-22

## Status

Accepted by the owner on 2026-11-22 ("把我的帳號改成超級帳號 … 個人頁面多一個可以查看其他會員的功能").

## Context

The owner wants their own account to be a "super account": to see who has signed up, to try on
without the daily limits, and later to message any member. Until now the only special status was the
no-charge list (`TRY_ON_UNLIMITED_EMAILS`, ADR 0039 and 0082), which waives points and limits but gives
no view of other members.

## Decision

1. Administrators are named in `ADMIN_EMAILS` (comma-separated), set in Vercel and never written in the
   repository, like the no-charge list. Only an address Supabase or the provider has confirmed counts
   (`emailVerified`), so signing up with the owner's address gives nothing. No database change.
2. An administrator is held by neither daily try-on limit (member or site). Points are still charged
   unless the address is also on the no-charge list; the owner's address is on both.
3. Profile gains a Members section, shown only to administrators. The page checks on the server, and
   `listMembers` checks again before reading anything, so the list cannot be had by asking for
   `?section=members` or calling the function without being one.
4. Each row: name and picture, email (half hidden behind an eye, as on Settings), when the account was
   made and last signed in, how it signs in (marks), the member's own pieces (samples left out) and
   points (or "Unlimited points" for the no-charge list), newest first. Accounts come from Supabase
   Auth's admin API with the server key; the rest from Ordrobe's tables, joined by the Supabase user id.
   An account that has not opened Ordrobe yet shows "Not opened yet" and "No closet yet".
5. The privacy policy (English and Chinese) now says the administrator can see this list, and that it
   does not show photos or pieces.
6. Messaging any member, without being friends, is part of the friend chat (ADR 0095) and is built with
   it; there is no messaging yet.

## Consequences

- A second administrator is one more address in `ADMIN_EMAILS`; removing one takes effect on the next
  deployment.
- The list reads up to 10,000 accounts (10 pages of 1,000); past that it needs paging in the page itself.
- Production gets `ADMIN_EMAILS` at the switch (phase 6 of proposal 0002); until then only Preview has it.
