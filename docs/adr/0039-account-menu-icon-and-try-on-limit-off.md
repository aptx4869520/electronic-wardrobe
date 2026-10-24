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

## Addendum (2026-10-24): the limit comes from the environment

Accepted by the owner before the production switch. `TRY_ON_DAILY_LIMIT` sets new try-on pictures per
member per rolling day: 6 when unset, `off` for no limit (the Preview, for the owner's testing), or a
whole number. A value that cannot be read keeps 6, so a mistake never lifts the limit. Production
leaves it unset.

## Addendum (2026-10-25): three a day, and an allowance list

Owner: classmates will test the site, and each try-on costs money (about US$0.08-0.12 for a usual look,
up to about US$0.55 with a dress, whose every step uses nano-banana-pro). The default is now 3 new
pictures per member per rolling day. `TRY_ON_UNLIMITED_EMAILS` (comma-separated, set on Vercel; an
address is personal data, so it stays out of the code) lists members with no limit, matched only when
Firebase has verified the address. A per-member limit does not cap the total, since accounts are free to
make; a site-wide daily cap was proposed and is not built yet.

Later the same day (owner, "加入全站上限每日40"): the site as a whole makes at most 40 new pictures per
rolling day (`TRY_ON_SITE_DAILY_LIMIT`, same rules as the member's). Each claim takes one site-wide
advisory lock before counting, so two members cannot both take the last picture. Members see
"Today's try-ons for everyone are used up" rather than their own limit's message. Listed accounts
are held by neither limit, so demos never stop, but their pictures still count toward the 40, since
the cap is about what a day costs.
