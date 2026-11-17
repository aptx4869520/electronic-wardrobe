import { ecpayText, readEcpayForm } from "@/features/payments/server/ecpay-form";
import { paymentNotificationsFor } from "@/features/payments/server/payment-service-for";

// A plan's recurring charge after the first (PeriodReturnURL, ADR 0082). ECPay sends each once.
export async function POST(request: Request) {
  const payments = paymentNotificationsFor();
  const fields = await readEcpayForm(request);
  if (!payments || !fields) return ecpayText("0|Unavailable", 503);
  try {
    const ack = await payments.recordRenewal(fields);
    return ack ? ecpayText(ack) : ecpayText("0|Rejected", 400);
  } catch (error) {
    console.warn("ECPay renewal failed:", (error as Error)?.name, (error as Error)?.message);
    return ecpayText("0|Error", 500);
  }
}
