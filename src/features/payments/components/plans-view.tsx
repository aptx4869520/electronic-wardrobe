"use client";

import Link from "next/link";
import { useState } from "react";
import { FREE_POINTS, PACKS, PLAN_POINTS, PLANS, POINT_COST, type Product } from "@/features/credits/pricing";
import { cancelPlan, startCheckout } from "@/features/payments/actions/payments";
import { formatLocal, formatNtd } from "@/features/payments/local-prices";
import type { PlansPageData } from "@/features/payments/plans-data";
import styles from "@/features/payments/components/plans-view.module.css";


// The signed form goes to ECPay from the browser: card details are typed on ECPay's page only.
function postTo(action: string, fields: Readonly<Record<string, string>>) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = action;
  form.style.display = "none";
  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.append(input);
  }
  document.body.append(form);
  form.submit();
}

const CHECKOUT_MESSAGES: Record<string, string> = {
  "has-plan": "You already have a plan. Cancel it first to change plans.",
  "sign-in-required": "Sign in to buy points.",
  unavailable: "Payments are unavailable right now. Please try again shortly.",
  invalid: "This item is not available.",
};

export function PlansView({ member, signedIn, payments, currency }: PlansPageData) {
  // In another currency, an approximation beside the NT$ that is charged.
  const price = (ntd: number) => (currency ? formatLocal(ntd, currency) : formatNtd(ntd));
  const charged = (ntd: number) => (currency ? <p className={styles.detail}>Charged {formatNtd(ntd)}</p> : null);
  const [busy, setBusy] = useState<Product | null>(null);
  const [message, setMessage] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const livePlan = member?.plan?.renews ?? false;

  async function buy(product: Product) {
    setBusy(product);
    setMessage("");
    const result = await startCheckout(product).catch(() => ({ status: "unavailable" as const }));
    if (result.status === "form") {
      postTo(result.action, result.fields);
      return;
    }
    setBusy(null);
    setMessage(CHECKOUT_MESSAGES[result.status] ?? CHECKOUT_MESSAGES.unavailable);
  }

  async function cancel() {
    setCanceling(true);
    const result = await cancelPlan().catch(() => ({ status: "unavailable" as const }));
    setCanceling(false);
    setConfirmCancel(false);
    setMessage(result.status === "canceled"
      ? "Your plan will not renew. Its points keep coming until the date shown."
      : result.status === "no-plan" ? "There is no plan to cancel." : "The plan could not be cancelled. Please try again shortly.");
  }

  // A visitor signs in first; then the same button buys.
  function action(product: Product, label: string) {
    if (!signedIn) return <Link className={styles.buy} href={`/login?next=${encodeURIComponent("/plans")}`}>Sign in to buy</Link>;
    const disabled = payments === "off" || busy !== null || (PLANS.some((plan) => plan.product === product) && livePlan);
    return (
      <button type="button" className={styles.buy} disabled={disabled} aria-busy={busy === product} onClick={() => void buy(product)}>
        {busy === product ? "Going to ECPay…" : label}
      </button>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <h1>Points &amp; plans</h1>
        <p>
          Each picture step costs points. A top and trousers on the mannequin take {POINT_COST.piece * 2 + POINT_COST.cutout} points;
          looks you already made open for free.
        </p>
      </header>

      {member ? (
        <section className={styles.balance} aria-labelledby="balance-title">
          <div>
            <h2 id="balance-title" className={styles.label}>Your points</h2>
            <p className={styles.total}>{member.free ? "Unlimited" : member.balance}</p>
            {member.free ? null : (
              <p className={styles.detail}>{member.planPoints} from free and plan points · {member.paidPoints} bought</p>
            )}
          </div>
          <div className={styles.planState}>
            {member.plan ? (
              <>
                <p><strong>{member.plan.name}</strong> · {member.plan.renews ? `renews, paid until ${member.plan.until}` : `ends ${member.plan.until}`}</p>
                {member.plan.renews ? (
                  confirmCancel ? (
                    <div className={styles.confirm}>
                      <span>Stop renewing? This cannot be undone.</span>
                      <button type="button" className={styles.danger} disabled={canceling} onClick={() => void cancel()}>
                        {canceling ? "Cancelling…" : "Stop renewing"}
                      </button>
                      <button type="button" disabled={canceling} onClick={() => setConfirmCancel(false)}>Keep plan</button>
                    </div>
                  ) : (
                    <button type="button" className={styles.quiet} onClick={() => setConfirmCancel(true)}>Cancel plan</button>
                  )
                ) : null}
              </>
            ) : (
              <p>Free · {FREE_POINTS.monthlyTopUp} points each month</p>
            )}
          </div>
        </section>
      ) : null}

      {message ? <p className={styles.message} role="status">{message}</p> : null}
      {payments === "off" ? <p className={styles.message} role="status">Payments are not open yet.</p> : null}

      <section aria-labelledby="plans-title">
        <h2 id="plans-title" className={styles.sectionTitle}>Plans</h2>
        <ul className={styles.cards}>
          <li className={styles.card}>
            <h3>Free</h3>
            <p className={styles.price}>{price(0).replace("≈ ", "")}</p>
            <ul className={styles.points}>
              <li>{FREE_POINTS.signup} points to start</li>
              <li>Topped up to {FREE_POINTS.monthlyTopUp} each month</li>
              <li>Laid-on previews always free</li>
            </ul>
          </li>
          {PLANS.map((plan) => (
            <li key={plan.product} className={`${styles.card} ${plan.product === "monthly" ? styles.featured : ""}`}>
              <h3>{plan.name}</h3>
              <p className={styles.price}>{price(plan.priceNtd)}<span>/{plan.period}</span></p>
              {charged(plan.priceNtd)}
              <ul className={styles.points}>
                <li>{PLAN_POINTS.monthly} points every month</li>
                <li>Unused points carry over, up to {PLAN_POINTS.cap}</li>
                {plan.period === "year" ? <li>Two months free against monthly</li> : <li>Cancel any time</li>}
              </ul>
              {action(plan.product, livePlan && member?.plan?.product === plan.product ? "Your plan" : "Subscribe")}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="packs-title">
        <h2 id="packs-title" className={styles.sectionTitle}>Point packs</h2>
        <p className={styles.sectionNote}>Bought points never expire and are used after your plan&apos;s points.</p>
        <ul className={styles.cards}>
          {PACKS.map((pack) => (
            <li key={pack.product} className={styles.card}>
              <h3>{pack.points} points</h3>
              <p className={styles.price}>{price(pack.priceNtd)}</p>
              <p className={styles.detail}>
                {currency ? `Charged ${formatNtd(pack.priceNtd)} · ` : ""}{price(Math.round((pack.priceNtd / pack.points) * 10) / 10)} a point
              </p>
              {action(pack.product, "Buy")}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="questions-title" className={styles.questions}>
        <h2 id="questions-title" className={styles.sectionTitle}>Questions</h2>
        <details>
          <summary>What does each thing cost?</summary>
          <dl className={styles.costs}>
            <div><dt>Each piece put on the mannequin (clothing, shoes, a bag)</dt><dd>{POINT_COST.piece}</dd></div>
            <div><dt>Cutting out the finished look</dt><dd>{POINT_COST.cutout}</dd></div>
            <div><dt>The back view</dt><dd>{POINT_COST.turn}</dd></div>
            <div><dt>Each piece on your own photo</dt><dd>{POINT_COST.photoStep}</dd></div>
            <div><dt>A photo uploaded to your closet</dt><dd>{POINT_COST.upload}</dd></div>
            <div><dt>Touch up: redrawing a packshot</dt><dd>{POINT_COST.touchUpPackshot}</dd></div>
            <div><dt>Touch up: removing a hanger or clips</dt><dd>{POINT_COST.touchUpRepair}</dd></div>
            <div><dt>A look already made, or a laid-on preview</dt><dd>0</dd></div>
          </dl>
        </details>
        <details>
          <summary>What if a picture fails?</summary>
          <p>Its points come back. A picture that finished is paid for, even if you choose not to keep it.</p>
        </details>
        <details>
          <summary>Which currency am I charged in?</summary>
          <p>
            New Taiwan dollars (NT$), whatever currency a price is shown in. Prices in other currencies are
            approximate; your card issuer converts the NT$ amount at its own rate.
          </p>
        </details>
      </section>

      {member && member.recent.length > 0 ? (
        <section aria-labelledby="recent-title">
          <h2 id="recent-title" className={styles.sectionTitle}>Recent</h2>
          <ul className={styles.recent}>
            {member.recent.map((entry) => (
              <li key={entry.key}>
                <span>{entry.label}</span>
                <span className={styles.date}>{entry.date}</span>
                <span className={entry.delta > 0 ? styles.plus : styles.minus}>{entry.delta > 0 ? `+${entry.delta}` : entry.delta}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <footer className={styles.footer}>
        <p>Payments are handled by ECPay. Card details are entered on ECPay&apos;s page and never reach us. Prices include tax.</p>
        {payments === "test" ? <p className={styles.test}>Test mode: ECPay&apos;s test environment, no real charge.</p> : null}
      </footer>
    </main>
  );
}
