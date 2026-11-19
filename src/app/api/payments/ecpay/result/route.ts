import { after, NextResponse } from "next/server";
import { readEcpayForm } from "@/features/payments/server/ecpay-form";
import { paymentNotificationsFor } from "@/features/payments/server/payment-service-for";
import { sendPaymentReceipt } from "@/features/payments/server/send-payment-receipt";

// The member's browser, sent back by ECPay with the signed result (OrderResultURL, ADR 0082). It is
// recorded like ECPay's own notification (counted once), so points arrive even before that one does;
// then the browser goes on to the result page, which reads the order from the database.
export async function POST(request: Request) {
  const fields = await readEcpayForm(request);
  const order = fields?.MerchantTradeNo ?? "";
  const payments = paymentNotificationsFor();
  if (payments && fields) {
    const recorded = await payments.recordPayment(fields).catch((error: unknown) => {
      console.warn("ECPay result could not be recorded:", (error as Error)?.name, (error as Error)?.message);
      return null;
    });
    // Recorded here first (ECPay's notice can come later): the receipt goes from here (ADR 0085).
    const paid = recorded?.newlyPaid;
    if (paid) after(() => sendPaymentReceipt(paid));
  }
  const target = new URL("/plans/result", request.url);
  if (/^[A-Za-z0-9]{1,20}$/.test(order)) target.searchParams.set("order", order);
  return NextResponse.redirect(target, 303);
}
