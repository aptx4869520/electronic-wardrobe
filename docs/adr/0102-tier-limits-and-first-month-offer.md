# ADR 0102: What each tier keeps, and the first-month offer

Date: 2026-11-23

## Status

Accepted by the owner on 2026-11-23: "分級表照你建議的" (the table proposed with the pass prices), "選 A
加首月優惠" (prices stay NT$199/399/799 with a first-month offer instead of a lower list price), and
"Standard 首月 99（建議）" from four offers. Amends ADR 0099 (passes); keeps its prices and allowances.

## Context

ADR 0099 made recording the closet free and kept payment for generated pictures. The owner asked for
the tiers to differ in more than points ("免費的人基本上只能有30件單品 … 第二～三級就到無上限"). A limit of
30 would stop most members within a day, before they see what the closet does, so the limits sit where
only a large closet or heavy planning meets them. For new members, a first-month price lowers the first
step to a pass without lowering the list price, which would be hard to raise again.

## Decision

1. **What each tier keeps** (`TIER_LIMITS` in `src/features/credits/pricing.ts`):

   | | Free | Standard | Plus | Pro |
   |---|---|---|---|---|
   | Pieces (samples not counted) | 100 | 300 | no limit | no limit |
   | Packing lists | 3 | 10 | no limit | no limit |
   | Wishes | 20 | 100 | no limit | no limit |
   | Points each month | topped up to 10 | 42 | 86 | 180 |

   A member's tier is their live pass, else free. Accounts in `TRY_ON_UNLIMITED_EMAILS` have no limits.
2. **A soft limit**: at the limit, adding is refused with a sentence that names the limit and says a
   pass makes room; nothing kept is hidden or removed, so a pass that ends never takes pieces away. The
   check runs just before the add (`fullMessage` in `src/features/credits/server/room-check.ts`), not in
   the add's own transaction, so two adds at once can pass one over; that is accepted.
3. **The first-month offer**: the Standard pass bought by the month costs NT$99 the first time a
   workspace buys any pass, with its full 42 points. Yearly passes, Plus and Pro are not discounted. An
   order keeps the price it was made at (`payments.amount_ntd`), so ECPay's amount check, the receipt
   and the result page follow it; an unpaid order does not use the offer up. Worst case, with every point
   used, a member costs about NT$7 (NT$96.3 received after the 2.75% fee against 42 × NT$2.47).
4. **The Plans page** shows each tier's limits, and the Standard month with NT$199 struck through above
   NT$99 and "首月優惠" below, the same way the yearly card shows its saving. Visitors see the offer too.

Still to come, each needing its own work: the AI weather pick free once or three times a day for Plus and
Pro, photo try-ons included each month for Pro, and Pro-only features (more mannequin bodies, a
high-resolution export, generation first in line).

## Consequences

- No migration: tiers come from `subscriptions`, counts from `garments`, `packing_lists` and `wishes`,
  and the offer from `payments`.
- Prices and limits are tuned in `pricing.ts` (`TIER_LIMITS`, `FIRST_MONTH`); tests in
  `pricing.test.ts` and `payment-service.integration.test.ts`.
- A member can make several accounts to use the offer more than once; each needs its own email, and the
  loss per account is about NT$7 at most, so nothing more is done about it.
