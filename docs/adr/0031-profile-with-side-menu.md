# ADR 0031: The member's profile is a page with a side menu, and members edit their own profile

Date: 2026-10-17

## Status

Accepted by the owner on 2026-10-17 ("重新設計登入後的會員頁面 應該要有左邊有一些選單可以設置暱稱 個人資料 查看朋友名單").

## Context

The profile stacked everything on one page (summary, friends, looks) and the name shown was the
Google name; members could not set what friends see. `app_users` already had `display_name`,
`username` (unique ignoring case) and `bio`, and sign-in writes `display_name` only when the member
is first created, so an edited name is not overwritten.

## Decisions

1. `/profile?section=` with a side menu (a sideways row of pills on phones): Overview (counts,
   shortcuts, saved looks), Profile (name, optional @username, bio; the picture stays the Google one),
   Friends (invite, requests, friends, waiting), Suggestions (looks friends sent, with a count),
   Privacy (pieces hidden from friends, with "Show to friends"; blocked members) and Account (sign out).
2. The profile shows the stored name and bio, not the Google name.
3. Usernames are 3–30 lowercase letters, numbers, `_` or `.`; a leading `@` and capitals are
   normalised; a taken one is refused. Names up to 60 characters, bios up to 160.
4. No schema change.

## Consequences

- Friends see the name the member chose (invites, suggestions, friend lists).
- Usernames are not used to find people yet; finding by username could come later.
