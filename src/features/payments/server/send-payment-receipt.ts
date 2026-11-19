import "server-only";
import { getFirebaseAdminAuth } from "@/features/auth/firebase-admin";
import { paymentReceipt } from "@/features/payments/payment-receipt";
import type { NewlyPaid } from "@/features/payments/services/payment-service";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { readEmailConfig, sendEmail } from "@/lib/server/email/resend";
import { readEcpayConfig } from "@/lib/server/payments/ecpay";

// The receipt for a payment just recorded (ADR 0085), sent after ECPay has its answer. The address is
// the one on the member's sign-in account (Firebase), read when sending, so none is stored here.
// Best effort: a failure is logged and never undoes the payment; Resend's idempotency key keeps a
// repeated attempt from sending twice.
export async function sendPaymentReceipt(paid: NewlyPaid): Promise<void> {
  const config = readEmailConfig();
  if (!config) return;
  try {
    const owner = await runPostgresTransaction((transaction) => transaction.query<{ provider_subject: string }>(
      `select ai.provider_subject from public.workspaces w
         join public.auth_identities ai on ai.app_user_id = w.created_by_app_user_id and ai.provider = 'firebase'
        where w.id = $1 limit 1`,
      [paid.workspaceId],
    ));
    const subject = owner.rows[0]?.provider_subject;
    const user = subject ? await getFirebaseAdminAuth().getUser(subject) : null;
    if (!user?.email) {
      console.warn("Payment receipt not sent: no email on the account for", paid.merchantTradeNo);
      return;
    }
    const receipt = paymentReceipt(paid, { siteUrl: process.env.SITE_URL?.trim() || null, test: readEcpayConfig()?.stage ?? true });
    const result = await sendEmail({ to: user.email, ...receipt, idempotencyKey: `payment-receipt/${paid.merchantTradeNo}` }, config);
    if (!result.ok) console.warn("Payment receipt not sent:", paid.merchantTradeNo, result.status, result.message);
  } catch (error) {
    console.warn("Payment receipt failed:", paid.merchantTradeNo, (error as Error)?.name, (error as Error)?.message);
  }
}
