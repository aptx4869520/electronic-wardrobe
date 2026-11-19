# ADR 0085: A receipt email after each payment, sent with Resend

Date: 2026-11-19

## Status

Accepted by the owner on 2026-11-19 ("我需要再付款後寄通知信件"; chose Resend with the owner's own domain
over a Gmail app password).

## Decision

1. When a payment is recorded as paid, the member gets one email: the item, the NT$ amount, the day
   (Asia/Taipei), the order number, a plan's end, a link to /plans (from SITE_URL), and, on ECPay's
   test environment, "[Test]" and a note that no card was charged. English, like the site.
2. Once: `recordPayment` returns `newlyPaid` only from the call that turned the order paid (the row is
   locked), whichever of ECPay's notice and the member's returning browser comes first. Resend's
   `Idempotency-Key: payment-receipt/<order>` (kept 24 hours) stops a repeat as well.
3. Sent with Next's `after()`, so ECPay gets its "1|OK" first. Best effort: a failure is logged and never
   undoes the payment or its points.
4. The address is the one on the member's Firebase sign-in account, read when sending (workspace owner
   → auth_identities provider 'firebase' → Firebase Admin getUser). No email is stored; no migration.
5. Resend's REST API through fetch (no SDK dependency). Settings: RESEND_API_KEY (sensitive) and
   EMAIL_FROM ("Electronic Wardrobe <no-reply@domain>", on a domain verified in Resend). Without both,
   nothing is sent and payments work as before.

## Consequences

- Resend receives the member's address and the receipt's text (a processor of that data); its Free
  plan allows 3,000 emails a month and 100 a day (resend.com/pricing, 2026-11-19).
- Needs the owner's domain verified in Resend (DNS records); a vercel.app address cannot be verified,
  and Resend's testing domain only sends to the Resend account's own address.
- Checked: unit tests (Resend request and refusal, receipt text for a pack and a plan), the local
  database test that only the first notice returns `newlyPaid`, the receipt rendered at 375px.
- Not checked: a real send through Resend (no key yet), how mail clients render it, a signed-in
  payment end to end.
