import { after } from "next/server";
import { ecpayText, readEcpayForm } from "@/features/payments/server/ecpay-form";
import { paymentNotificationsFor } from "@/features/payments/server/payment-service-for";
import { sendPaymentReceipt } from "@/features/payments/server/send-payment-receipt";

// ECPay's server tells us a payment's result (ReturnURL, ADR 0082). "1|OK" once it is recorded.
export async function POST(request: Request) {
  const payments = paymentNotificationsFor();
  const fields = await readEcpayForm(request);
  if (!payments || !fields) return ecpayText("0|Unavailable", 503);
  try {
    const recorded = await payments.recordPayment(fields);
    // The receipt goes after ECPay has its answer (ADR 0085), once: only the call that recorded it.
    const paid = recorded?.newlyPaid;
    if (paid) after(() => sendPaymentReceipt(paid));
    return recorded ? ecpayText(recorded.ack) : ecpayText("0|Rejected", 400);
  } catch (error) {
    console.warn("ECPay notification failed:", (error as Error)?.name, (error as Error)?.message);
    // ECPay posts again later.
    return ecpayText("0|Error", 500);
  }
}
