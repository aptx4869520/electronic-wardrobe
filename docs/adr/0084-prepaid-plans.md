# ADR 0084: Prepaid plans instead of 定期定額, and a review before ECPay

Date: 2026-11-19

## Status

Accepted by the owner on 2026-11-19 ("先照建議做", after comparing ways to sell plans without becoming
an ECPay 特約賣家). Supersedes ADR 0082 decision 8 for new plans; ADR 0082's 定期定額 code stays for
plans bought under it.

## Context

ECPay's support page lists 定期定額 among the services of 特約賣家 only (support.ecpay.com.tw/25120,
read 2026-11-19); whether the owner's account can have it, and at what cost, is not known. Without it a
monthly or yearly plan cannot be charged again. ECPay's AIO page cannot be styled; an embedded card form
(站內付2.0, TapPay Fields) needs a contract as well.

## Decision

1. The monthly (NT$199) and yearly (NT$1,990) plans are one card payment each (ECPay AIO, no Period
   fields), never charged again. Prices and plan points (32 a month, plan points capped at 64) are
   unchanged.
2. Buying a plan while one has time left adds the month or year after its end (the same
   `subscriptions` row, its `plan` set to the one bought last); otherwise a plan starts at payment.
   No grace days: nothing is retried.
3. No migration: a prepaid plan is a `subscriptions` row with status `canceled` ("no more charges"),
   its points coming until `current_period_end`. Rows with status `active` are ADR 0082's 定期定額 plans:
   still renewed by PeriodReturnURL, cancelled with CreditCardPeriodAction, and they block buying
   another plan until cancelled.
4. A prepaid plan's points are given per month paid for, not per calendar month: the grant's reference
   is the number of months left (`monthsLeft`, 1 in the last month). A month bought on the 20th gives
   one grant, not one in each calendar month it touches; a year bought with 7 days left on a month
   gives 13 grants in all. ADR 0082 plans keep calendar months.
5. ECPay's page is in English (`Language=ENG`, developers.ecpay.com.tw/?p=2862; part of CheckMacValue).
6. /plans: buying opens a review sheet (what you get, when it starts, no renewal, the NT$ total and the
   local approximation) before the browser leaves for ECPay. A prepaid plan's last 7 days show a
   reminder on /plans. The guide answers "Does a plan renew by itself?".

## Consequences

- No 定期定額 contract or 特約 status is needed; the owner's current ECPay account sells everything.
- Members must come back to keep a plan; the reminder is on /plans only (the site sends no email).
  Retention is expected to be lower than with renewal; revisit 定期定額 once paying members justify it.
- A plan bought under ADR 0082 that was cancelled and then extended switches to month-left grants,
  which can give one extra month's points once (only test payments exist).
- Checked: unit tests (`monthsLeft`, `Language` signed), local database tests for a month, a year added
  after it, grants per month paid for, and the old renewing plan's renewal and cancel.
- Not checked: ECPay's English page with the real form (stage), and a signed-in purchase end to end.
