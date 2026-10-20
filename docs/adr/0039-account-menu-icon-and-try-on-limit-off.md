# ADR 0039: An icon opens the account menu; the try-on limit is off while testing

Date: 2026-10-20

## Status

Accepted by the owner on 2026-10-20. Changes ADR 0030's header inbox menu and ADR 0026's daily limit.

## Decisions

1. The header's "Profile" link becomes a menu icon (three lines, a cross while open, a red dot when
   something waits). It opens on click, not hover, so it works the same on touch; Escape or a press
   outside closes it. The menu is a translucent strip under the icon: waiting requests and
   suggestions (links to the profile sections that answer them), Profile, Friends, Log out.
2. The try-on daily limit is off (`TRY_ON_POLICY.dailyLimit = null`) so the owner can test freely.
   Once testing is done it becomes 6 a day. The service still enforces a limit whenever one is
   set, which the integration tests check with 3.

## Consequences

- Friend requests are no longer answered inside the header menu; the menu links to them.
- Until the limit is set again, each new try-on costs money without a cap per member.
