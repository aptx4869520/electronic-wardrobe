import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresPointsReader } from "@/features/credits/credit-ledger";
import { OFFERS, PASSES } from "@/features/credits/pricing";
import { PaymentResultRefresh } from "@/features/payments/components/payment-result-refresh";
import { paymentNotificationsFor } from "@/features/payments/server/payment-service-for";
import { getMessages } from "@/i18n/server";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import styles from "@/features/payments/components/plans-view.module.css";

export const metadata: Metadata = { title: "Payment — Ordrobe" };

// Where ECPay sends the member back (ADR 0082). The order is read from the database, in the member's
// own workspace only; the address alone proves nothing.
async function PaymentResult({ searchParams }: { readonly searchParams: Promise<{ order?: string }> }) {
  const { order } = await searchParams;
  const messages = await getMessages();
  const t = messages.account.paymentResult;
  const plans = messages.account.plans;
  const session = await getPersonalWorkspaceSession();
  const payments = paymentNotificationsFor();
  const payment = session.kind === "authenticated" && payments && order && /^[A-Za-z0-9]{1,20}$/.test(order)
    ? await payments.payment(session.context.workspaceId, order).catch(() => null)
    : null;
  const balance = payment?.status === "paid" && session.kind === "authenticated"
    ? (await createPostgresPointsReader(runPostgresTransaction, session.context.workspaceId).balance().catch(() => null))?.total ?? null
    : null;
  const offer = payment ? OFFERS[payment.product] : null;

  // What was bought, in the member's language (the offer's own name is English).
  const offerName = offer ? (offer.kind === "pack" ? plans.packName(payment?.points ?? offer.points) : plans.planName(PASSES[offer.tier].name, offer.period)) : "";

  let title = t.notFoundTitle;
  let detail = t.notFoundDetail;
  if (payment?.status === "paid" && offer) {
    title = t.completeTitle;
    detail = offer.kind === "pack" ? t.packAdded(payment.points ?? offer.points, balance) : t.planStarted(offerName, balance);
  } else if (payment?.status === "failed") {
    title = t.failedTitle;
    detail = t.failedDetail;
  } else if (payment?.status === "pending") {
    title = t.pendingTitle;
    detail = t.pendingDetail;
  }

  return (
    <main className={styles.page}>
      {payment?.status === "pending" ? <PaymentResultRefresh /> : null}
      <header className={styles.head} role="status">
        <h1>{title}</h1>
        <p>{detail}</p>
        {payment && offer ? <p>{t.orderLine(offerName, payment.amountNtd.toLocaleString("en-US"), payment.merchantTradeNo)}</p> : null}
      </header>
      <p><Link className={styles.buy} href="/plans">{t.back}</Link></p>
    </main>
  );
}

export default function PaymentResultRoute({ searchParams }: { readonly searchParams: Promise<{ order?: string }> }) {
  return (
    <Suspense fallback={null}>
      <PaymentResult searchParams={searchParams} />
    </Suspense>
  );
}
