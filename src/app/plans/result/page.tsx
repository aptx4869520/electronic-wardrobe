import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresPointsReader } from "@/features/credits/credit-ledger";
import { OFFERS } from "@/features/credits/pricing";
import { PaymentResultRefresh } from "@/features/payments/components/payment-result-refresh";
import { paymentNotificationsFor } from "@/features/payments/server/payment-service-for";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import styles from "@/features/payments/components/plans-view.module.css";

export const metadata: Metadata = { title: "Payment — Electronic Wardrobe" };

// Where ECPay sends the member back (ADR 0082). The order is read from the database, in the member's
// own workspace only; the address alone proves nothing.
async function PaymentResult({ searchParams }: { readonly searchParams: Promise<{ order?: string }> }) {
  const { order } = await searchParams;
  const session = await getPersonalWorkspaceSession();
  const payments = paymentNotificationsFor();
  const payment = session.kind === "authenticated" && payments && order && /^[A-Za-z0-9]{1,20}$/.test(order)
    ? await payments.payment(session.context.workspaceId, order).catch(() => null)
    : null;
  const balance = payment?.status === "paid" && session.kind === "authenticated"
    ? (await createPostgresPointsReader(runPostgresTransaction, session.context.workspaceId).balance().catch(() => null))?.total ?? null
    : null;
  const offer = payment ? OFFERS[payment.product] : null;

  let title = "We could not find this payment";
  let detail = "If you were charged, it will appear on your Points & plans page shortly.";
  if (payment?.status === "paid" && offer) {
    title = "Payment complete";
    detail = offer.kind === "pack"
      ? `${offer.points} points were added.${balance !== null ? ` You now have ${balance} points.` : ""}`
      : `Your ${offer.name.toLowerCase()} has started.${balance !== null ? ` You now have ${balance} points.` : ""}`;
  } else if (payment?.status === "failed") {
    title = "The payment did not go through";
    detail = "Nothing was charged. You can try again with another card.";
  } else if (payment?.status === "pending") {
    title = "Waiting for ECPay";
    detail = "This page updates by itself once ECPay confirms the payment.";
  }

  return (
    <main className={styles.page}>
      {payment?.status === "pending" ? <PaymentResultRefresh /> : null}
      <header className={styles.head} role="status">
        <h1>{title}</h1>
        <p>{detail}</p>
        {payment && offer ? <p>{offer.name} · NT${payment.amountNtd.toLocaleString("en-US")} · order {payment.merchantTradeNo}</p> : null}
      </header>
      <p><Link className={styles.buy} href="/plans">Back to Points &amp; plans</Link></p>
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
