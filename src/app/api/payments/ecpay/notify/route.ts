import { ecpayText, readEcpayForm } from "@/features/payments/server/ecpay-form";
import { paymentNotificationsFor } from "@/features/payments/server/payment-service-for";

// ECPay's server tells us a payment's result (ReturnURL, ADR 0082). "1|OK" once it is recorded.
export async function POST(request: Request) {
  const payments = paymentNotificationsFor();
  const fields = await readEcpayForm(request);
  if (!payments || !fields) return ecpayText("0|Unavailable", 503);
  try {
    const recorded = await payments.recordPayment(fields);
    return recorded ? ecpayText(recorded.ack) : ecpayText("0|Rejected", 400);
  } catch (error) {
    console.warn("ECPay notification failed:", (error as Error)?.name, (error as Error)?.message);
    // ECPay posts again later.
    return ecpayText("0|Error", 500);
  }
}
