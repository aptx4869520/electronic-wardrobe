# ADR 0080: Points, plans and payment (all-FASHN pricing)

Date: 2026-11-17

## Status

Accepted 2026-11-17 with the changes in ADR 0082 (point pools, unique per workspace, grants given
when read). Originally: PROPOSED, not accepted. The owner chose the model (C + D: a subscription with monthly points and
point packs, a free low-quality preview, a free allowance to start) and all-FASHN generation
(2026-11-17, "照建議改"). The schema below is to be agreed before any migration.

## Context

Every generated picture costs money. FASHN's API (read 2026-11-17, help.fashn.ai/plans-and-pricing/
api-pricing): US$0.075 a credit, no volume tiers for new customers, failed predictions free, top-ups
expire after 12 months. Measured on the account's balance (`GET /v1/credits`) the same day, one call
each: Packshot 2, Try-On Max (balanced, 1k) with boots 2, with a tote 2, Edit (balanced, 1k) turning a
dressed mannequin to its back 2. All four looked right (boots on the feet, the tote in a hand, the back
of the jacket and the shirt's hem). Background Remove is 1 by the table.

IDM-VTON (CC BY-NC-SA) and flux-canny-dev (shading laid-on looks, ADR 0052) are not for commercial
use; all-FASHN removes both. The depth map for the 360° view stays on Replicate (FASHN has none, under
US$0.001 a picture).

## Proposal

### Points

One point is one FASHN credit, so costs and prices move together. What a member spends:

| Action | Points |
|---|---|
| A clothing piece put on (top, bottoms, outerwear, dress) | 2 |
| Shoes, a bag, a worn accessory | 2 |
| The finished look cut out | 1 |
| The back view (Edit) | 2 |
| A photo uploaded, one side (Packshot 2 + background removal 1) | 3 |
| A photo try-on, each piece | 2 |
| Laid-on preview (no shading) | 0 |
| A look already made (same key) | 0 |

A top and trousers: 5 points; with outerwear and shoes: 9.

### Plans (NT$, tax included; 1 point costs about NT$2.4 at US$1 = NT$32)

| Plan | Price | Points | Gross margin if all used |
|---|---|---|---|
| Free | 0 | 60 on sign-up, then 10 a month | (acquisition cost) |
| Monthly | 199 | 32 a month, carried over up to 64 | about 60% |
| Yearly | 1,990 | 32 a month | about 55% |
| Pack 50 | 350 | 50 | about 60% |
| Pack 150 | 900 | 150 | about 55% |
| Pack 400 | 2,200 | 400 | about 50% |

Margin: price / 1.05 (business tax) − 2.75% card fee − cost, over price / 1.05. Unused points raise it.

### Schema (to agree)

- `credit_entries`: append-only ledger. `id`, `workspace_id`, `delta` (signed integer), `reason`
  (`signup_grant`, `monthly_grant`, `subscription_grant`, `purchase`, `spend`, `refund`, `expiry`,
  `adjustment`), `reference` (the try-on look, asset or payment it is for), `expires_at`, `created_at`.
  Unique (`reason`, `reference`), so a webhook or a retry never counts twice. RLS on, no API grants.
- `payments`: `id`, `workspace_id`, `provider` (`ecpay`), `merchant_trade_no` (unique), `product`,
  `amount_ntd`, `status`, `paid_at`, provider fields needed to reconcile (no card data).
- `subscriptions`: `workspace_id`, `plan`, `status`, `current_period_end`, the provider's recurring
  reference.
- Spending: in the same transaction that starts a paid step, the workspace row is locked, the balance
  checked and a `spend` entry written; a look given up writes a `refund` for what was not used. The
  daily try-on limit (ADR 0039) becomes the balance; the site-wide daily cap stays as a safety net.

### Payment

ECPay (綠界) as a general seller first: no annual fee, individuals may register (NT$200,000 per 30
days), 2.75% a card payment (minimum NT$5) plus NT$1 an order, 定期定額 for the plans, e-invoices free
for the first 20,000 in year one. Stripe does not take Taiwan-registered businesses (stripe.com/global);
TapPay charges NT$5,000 setup and NT$11,000 a year and its recurring billing was not confirmed. Web
only: selling points inside an iOS or Android app would fall under the stores' in-app purchase rules.

## Open questions

- Business registration, tax and refund terms for digital points: to check with an accountant.
- Whether the photo-cutout outline check (ADR 0074) stays: on FASHN it would add 1 point an upload.
- Accessory kinds other than a bag were not tested on FASHN.
