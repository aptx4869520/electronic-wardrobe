# ADR 0082: Points ledger and ECPay payments

Date: 2026-11-17

## Status

Accepted by the owner on 2026-11-17: point packs and the monthly and yearly plans together, all three
tables of ADR 0080 at once (applied to the LOCAL database only; the cloud database waits for the
owner), points replace the daily try-on limit now, ECPay (the owner has a merchant account). Accepts
ADR 0080's prices and schema with the changes below. Supersedes the member's daily try-on limit of
ADR 0039 (the site-wide daily limit stays).

## Decision

### Ledger (`credit_entries`, migration 20261117090000)

1. A member's balance is the sum of an append-only ledger. Each entry has a `pool`: `plan` points
   (sign-up, the free monthly top-up, a plan's monthly points) are spent before `paid` ones (bought
   packs, never expire). Change from ADR 0080: without pools, the plan's carry-over cap of 64 would
   also have counted bought points.
2. Unique on (workspace, reason, reference, pool): a retried request or a repeated notification never
   counts twice. Change from ADR 0080: unique per workspace too.
3. Grants are given when points are read or spent, not by a job: 60 once; each calendar month
   (Asia/Taipei) either a plan's points (up to 32, so plan points stay at most 64) or, without a
   plan, a top-up to 10. Existing members get their 60 the same way, with no data migration.
4. Spending runs in the transaction that claims the try-on, with the workspace row locked. A failed
   look (`fail`, or a step that marks it failed) gives its points back to the pools they came from.
   An uploaded photo costs 3 when the packshot remover runs, given back when it throws or the plain
   photo is kept. Touch up is charged (addendum below); switching photo versions and the photo cutout
   check are not (Replicate, well under a cent, held by the daily photo limit).
5. Members on TRY_ON_UNLIMITED_EMAILS (verified addresses) are not charged.

### Payments (`payments`, `subscriptions`)

6. ECPay AIO, card only (ChoosePayment=Credit), read 2026-11-17 on developers.ecpay.com.tw. The
   server records a pending order and signs the form (CheckMacValue, SHA-256); the member's browser
   posts it to ECPay. No card data reaches the site.
7. Points come only from a notification signed with our key whose MerchantID and amount match the
   order. ReturnURL (ECPay's server) and OrderResultURL (the browser coming back) both record it, once.
   This also makes the whole flow work locally, where ECPay's server cannot reach the site.
   SimulatePaid=1 (ECPay's merchant site) counts only on the test environment.
8. Plans are 定期定額: monthly PeriodType M x99 charges, yearly Y x9. The first charge starts the
   subscription; each later charge (PeriodReturnURL, TotalSuccessTimes) extends it to the start plus
   that many periods, plus 3 days' grace. Cancelling calls CreditCardPeriodAction (Action=Cancel; cannot
   be undone); the plan's points continue until the end of the period paid for. One renewing plan at a
   time. Payments are kept even if a workspace is deleted (`on delete restrict`).
9. Settings: ECPAY_MERCHANT_ID, ECPAY_HASH_KEY, ECPAY_HASH_IV, ECPAY_MODE (`production` for real money,
   otherwise ECPay's test environment), optional SITE_URL for the callback addresses.

### Pages

10. /plans (Points & plans, in the account menu): prices for everyone, a member's points, plan, cancel
    and latest entries. /plans/result reads the order from the member's own workspace and refreshes
    while it is pending. Try-on and photo try-on show the cost and the balance and link to /plans when
    short.

## Consequences

- Checked: ECPay's published CheckMacValue example; ECPay's test environment accepted a one-time and a
  recurring order built by this code with its test merchant (the payment-method page), and rejected
  the same with a wrong key (CheckMacValue Error). Database tests: grants, pools, refunds, forged and
  wrong-amount notifications, repeats, simulated payments, renewals, lapse, cancel.
- Not yet: e-invoices (ECPay's invoice API is separate; a business must issue them), refunds of a
  payment (ECPay's merchant site for now), points expiry, an end-to-end payment signed in.

## Addendum 2026-11-17: Touch up

Owner: Touch up should cost points, less than an upload, but never below cost, so it cannot be abused.

- A packshot redo costs FASHN 3 credits (about NT$7.2). The cheapest point (400 for NT$2,200) brings
  about NT$5.1 after 5% business tax and the 2.75% card fee, so 1 point would lose money and 2 (about
  NT$10.2) is the least that does not: 2 points. A hanger or clip repair (nano-banana about US$0.039 a
  picture by third-party price lists, plus Grounded SAM and the background remover) costs about NT$1.5:
  1 point.
- Paid when it starts, kept whether or not the result is chosen (the models ran). Given back once when
  a run fails, finds nothing to fix, or loses its photo before finishing; never after it finished.
- Abuse: every redo costs at least what it costs us, so repeating it only spends more points; points
  that cost us without income are the free ones, capped per account (and sign-ups by Turnstile and the
  sign-up limit). Known gap: replaying an earlier step's signed token within its 30 minutes can start
  that step's next model run again unpaid (at most 1 credit each); closing it needs a stored job.
- Vercel Preview deployments are behind Vercel authentication, which would block ECPay's server
  notifications; OrderResultURL still records the payment when the member comes back.
- The cloud database needs migration 20261117090000 before this is deployed, or try-ons fail.
