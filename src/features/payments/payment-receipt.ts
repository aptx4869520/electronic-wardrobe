import { OFFERS } from "@/features/credits/pricing";
import { formatNtd } from "@/features/payments/local-prices";
import type { NewlyPaid } from "@/features/payments/services/payment-service";

// The email sent once a payment is recorded (ADR 0085): what was bought, what it cost, the order
// number to quote, and, for a plan, until when its points come. In English, like the site.

export interface Receipt {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

const day = (at: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Taipei", day: "numeric", month: "long", year: "numeric" }).format(at);

const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function paymentReceipt(paid: NewlyPaid, options: { readonly siteUrl: string | null; readonly test: boolean }): Receipt {
  const offer = OFFERS[paid.product];
  const item = offer.kind === "pack" ? `${offer.points} points` : offer.name;
  const rows: [string, string][] = [
    ["Item", item],
    ["Amount", `${formatNtd(paid.amountNtd)} (tax included)`],
    ["Paid on", day(paid.paidAt)],
    ["Order", paid.merchantTradeNo],
  ];
  if (offer.kind === "plan" && paid.planUntil) rows.push(["Plan points until", day(paid.planUntil)]);
  const note = offer.kind === "pack"
    ? "Your points are in your account now. Bought points never expire."
    : "Your plan's points are in your account now. The plan is paid once and does not renew; buy another month or year any time to add to it.";
  const link = options.siteUrl ? new URL("/plans", options.siteUrl).toString() : null;
  const subject = `${options.test ? "[Test] " : ""}Payment received: ${item}`;

  const text = [
    "Thank you. Your payment to Electronic Wardrobe went through.",
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    note,
    ...(link ? ["", `See your points: ${link}`] : []),
    ...(options.test ? ["", "This was a test payment on ECPay's test environment; no card was charged."] : []),
    "",
    "Payments are handled by ECPay. Keep this email and the order number for any question about it.",
  ].join("\n");

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Payment received</title></head>
<body style="margin:0;padding:32px 16px;background:#f2f0eb;font-family:-apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif;color:#141414">
  <div style="max-width:480px;margin:0 auto;padding:28px;border:1px solid #dedad2;border-radius:20px;background:#faf8f4">
    <p style="margin:0 0 6px;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#6b6760">Electronic Wardrobe</p>
    <h1 style="margin:0 0 18px;font-size:22px;font-weight:500">Payment received</h1>
    <table role="presentation" style="width:100%;border-collapse:collapse;font-size:14px">
      ${rows.map(([label, value]) => `<tr><td style="padding:9px 0;border-top:1px dashed #dedad2;color:#6b6760">${escape(label)}</td><td style="padding:9px 0;border-top:1px dashed #dedad2;text-align:right">${escape(value)}</td></tr>`).join("\n      ")}
    </table>
    <p style="margin:18px 0 0;font-size:14px;line-height:1.5">${escape(note)}</p>
    ${link ? `<p style="margin:22px 0 0"><a href="${escape(link)}" style="display:inline-block;padding:11px 20px;border-radius:999px;background:#141414;color:#faf8f4;text-decoration:none;font-size:14px">See your points</a></p>` : ""}
    ${options.test ? `<p style="margin:18px 0 0;font-size:12px;color:#6b6760">This was a test payment on ECPay's test environment; no card was charged.</p>` : ""}
    <p style="margin:22px 0 0;font-size:12px;line-height:1.5;color:#6b6760">Payments are handled by ECPay. Keep this email and the order number for any question about it.</p>
  </div>
</body></html>`;

  return { subject, html, text };
}
