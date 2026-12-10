# ADR 0110 — VIP and referral codes

Date: 2026-12-10. The owner asked for (1) VIP an administrator can give to a chosen account until a date, topping up at about cost plus a small fee and apart from the owner's no-charge account, and (2) a referral code at sign-up that gives the newcomer extra points and, later, the referrer a share. Approved: Members layout C (VIP group first) with A's in-row editor, the name "VIP", the local schema, and seeing who joined with whose code. Background and samples: [proposal 0005](../proposals/0005-cost-price-testers-and-referrals.md). Supplements ADR 0080 and 0094.

## VIP
- A grant has an end, a fee (default 10%), a monthly cap (default NT$3,000, Asia/Taipei month) and a note. It gives Pro's features through `memberTier`, not Pro's monthly 180 points. `TRY_ON_UNLIMITED_EMAILS` stays separate and cannot be given a grant from the page.
- Only point packs change. Points = floor((price/1.05 - max(5, 2.75%) - 1) / 2.475 / (1 + fee)): 118 / 305 / 747 at 10%, against 50 / 150 / 400. Passes keep their price and points.
- An order stores its points and grant at checkout, so a grant that ends or changes before the payment arrives does not change it. Bought points stay after VIP ends.
- A change closes the open row and adds another; nothing is overwritten. Every server action checks the administrator again.
- This holds only while no feature charges fewer points than the provider credits it uses; `pricing.test.ts` guards that.

## Referral codes
- Apart from the friend code, which can be reset and makes friends. One code a member, made on first view, with a sign-up link `/login?ref=CODE`.
- The code travels in account metadata (email) or a one-hour cookie (Google, GitHub). It is recorded once, only for an account made within the last hour, and never changes. Nobody can refer themselves.
- The newcomer gets +10 points at sign-up and +20 with the first payment at the usual price (not the NT$99 first month, not VIP packs), once each, as points that do not expire.
- Members shows "joined with X's code" on the newcomer and the list of people on the referrer.

## Not done
The referrer's share (10%, 12 months, one level, points only) waits for a refunded state on payments and a 14-day hold. One level is read here as outside the Multi-Level Marketing Supervision Act; confirm with the Fair Trade Commission, and tax with an accountant, before starting it.

## Consequences
- `memberTier` reads `vip_grants`: **migration `20261210090000` must be applied to a database before this code is deployed against it**, or member features fail there.
- The cap counts paid orders, so several checkouts opened at once can pass it; the price is still not below cost.
- If the database is out of reach at a first sign-in for over an hour, that account's code is lost; sign-in itself never fails for it.
- Considered and left out: a subscription row for VIP (no payment stands behind it) and reusing the friend code (a reset would break the record).
