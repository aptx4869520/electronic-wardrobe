"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FREE_POINTS, OFFERS, PACKS, PASS_TIERS, PASSES, PLANS, planProduct, POINT_COST, type Product } from "@/features/credits/pricing";
import { cancelPlan, startCheckout } from "@/features/payments/actions/payments";
import { formatLocal, formatNtd } from "@/features/payments/local-prices";
import type { PlanEntryView, PlansPageData } from "@/features/payments/plans-data";
import reveal from "@/components/reveal-label/reveal-label.module.css";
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

// Recent points, one heading per day (newest first), each line its change on the right.
function PointsHistory({ entries }: { readonly entries: readonly PlanEntryView[] }) {
  const days: { date: string; entries: PlanEntryView[] }[] = [];
  for (const entry of entries) {
    const last = days.at(-1);
    if (last?.date === entry.date) last.entries.push(entry);
    else days.push({ date: entry.date, entries: [entry] });
  }
  return (
    <section aria-labelledby="history-title" className={styles.history}>
      <h2 id="history-title" className={styles.sectionTitle}>Points history</h2>
      <div className={styles.historyCard}>
        {days.map((day) => (
          <div key={day.date} className={styles.day}>
            <h3 className={styles.dayDate}>{day.date}</h3>
            <ul>
              {day.entries.map((entry) => (
                <li key={entry.key}>
                  <span>{entry.label}</span>
                  <span className={entry.delta > 0 ? styles.plus : styles.minus}>
                    {entry.delta > 0 ? `+${entry.delta}` : `\u2212${-entry.delta}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

// A prepaid plan this close to its end is pointed out, with a way to buy the next period (ADR 0084).
const REMIND_DAYS = 7;

// A top and trousers on the mannequin, cut out: what "a look" means on the pass cards.
const LOOK_POINTS = POINT_COST.piece * 2 + POINT_COST.cutout;

// This month's use of a pass (ADR 0099): plan points are filled up to the allowance each month, so what
// is missing from it has been used. Rounded up, so 100% shows only when nothing is left.
function usedShare(allowance: number, planPoints: number): number {
  const left = Math.min(Math.max(planPoints, 0), allowance);
  const used = (allowance - left) / allowance;
  return used <= 0 ? 0 : Math.min(100, Math.ceil(used * 100));
}

// What the member is about to pay for, before the browser leaves for ECPay.
function ReviewSheet({ product, member, price, charged, busy, onClose, onPay }: {
  readonly product: Product;
  readonly member: PlansPageData["member"];
  readonly price: (ntd: number) => string;
  readonly charged: boolean;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onPay: (agreed: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [agreed, setAgreed] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);
  const offer = OFFERS[product];
  const extends_ = offer.kind === "plan" && member?.plan && !member.plan.renews ? member.plan.until : null;
  const rows: [string, string][] = offer.kind === "pack"
    ? [["You get", `${offer.points} points`], ["Expiry", "Never"]]
    : [
      ["You get", `${PASSES[offer.tier].points} points each month, for ${offer.period === "year" ? "12 months" : "1 month"}`],
      ["Each month", "Filled up again; unused points do not pile up"],
      ["Starts", extends_ ? `After your current plan, ${extends_}` : "Today"],
      ["Renewal", "None. Buy again when you want more time"],
    ];
  return (
    <dialog ref={dialog} className={styles.sheet} aria-labelledby="review-title" onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget && !busy) dialog.current?.close(); }}>
      <div className={styles.sheetBody}>
        <p className={styles.label}>Review</p>
        <h2 id="review-title">{offer.kind === "pack" ? `${offer.points} points` : offer.name}</h2>
        <dl className={styles.summary}>
          {rows.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}
          <div className={styles.summaryTotal}>
            <dt>Total</dt>
            <dd>{price(offer.priceNtd)}{charged ? <span>Charged {formatNtd(offer.priceNtd)}</span> : null}</dd>
          </div>
        </dl>
        <p className={styles.sheetNote}>Paid once. Next, ECPay&apos;s secure page asks for your card; card details never reach us.</p>
        <label className={styles.consent}>
          <input type="checkbox" checked={agreed} disabled={busy} onChange={(event) => setAgreed(event.target.checked)} autoFocus />
          <span>
            I agree to the <Link href="/terms" target="_blank">terms</Link>. Points and plans start as soon as I pay, so the
            7-day cancellation right for online purchases does not apply.
          </span>
        </label>
        <div className={styles.sheetActions}>
          <button type="button" className={styles.quiet} disabled={busy} onClick={() => dialog.current?.close()}>Back</button>
          <button type="button" className={styles.buy} disabled={busy || !agreed} aria-busy={busy} onClick={() => onPay(agreed)}>
            {busy ? "Going to ECPay…" : `Pay ${formatNtd(offer.priceNtd)}`}
          </button>
        </div>
      </div>
    </dialog>
  );
}

const CHECKOUT_MESSAGES: Record<string, string> = {
  "has-plan": "Your plan still renews by itself. Cancel it first to change plans.",
  "sign-in-required": "Sign in to buy points.",
  unavailable: "Payments are unavailable right now. Please try again shortly.",
  invalid: "This item is not available.",
  "consent-required": "Tick the box to agree to the terms before paying.",
};

export function PlansView({ member, signedIn, payments, currency }: PlansPageData) {
  // In another currency, an approximation beside the NT$ that is charged.
  const price = (ntd: number) => (currency ? formatLocal(ntd, currency) : formatNtd(ntd));
  const charged = (ntd: number) => (currency ? <p className={styles.detail}>Charged {formatNtd(ntd)}</p> : null);
  const [busy, setBusy] = useState<Product | null>(null);
  const [review, setReview] = useState<Product | null>(null);
  const [message, setMessage] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [period, setPeriod] = useState<"month" | "year">("month");
  // A 定期定額 plan (ADR 0082) that still renews; a prepaid plan can always be bought again.
  const renewing = member?.plan?.renews ?? false;
  const plan = member?.plan ?? null;
  const ending = plan && !plan.renews && plan.daysLeft <= REMIND_DAYS;

  async function pay(product: Product, agreed: boolean) {
    setBusy(product);
    setMessage("");
    const result = await startCheckout(product, agreed).catch(() => ({ status: "unavailable" as const }));
    if (result.status === "form") {
      postTo(result.action, result.fields);
      return;
    }
    setBusy(null);
    setReview(null);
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
    const disabled = payments === "off" || busy !== null || (PLANS.some((offer) => offer.product === product) && renewing);
    return (
      <button type="button" className={styles.buy} disabled={disabled} onClick={() => { setMessage(""); setReview(product); }}>
        {label}
      </button>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <h1>Points</h1>
        <p>
          Keeping your wardrobe is free. Making pictures costs points: a top and trousers on the mannequin take {LOOK_POINTS} points;
          looks you already made open for free.
        </p>
      </header>

      {member ? (
        <section className={styles.balance} aria-labelledby="balance-title">
          <div>
            <h2 id="balance-title" className={styles.label}>Your points</h2>
            {member.free ? (
              // An infinity mark, its word opening on hover or focus (owner, 2026-11-22): the word at
              // the size of a number filled the card.
              <p className={styles.total}>
                <span className={`${styles.unlimited} ${reveal.reveal}`} tabIndex={0}>
                  <svg viewBox="0 0 48 24" width="56" height="28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                    <path d="M24 12c-4.2-5.4-7.6-8-11-8a8 8 0 0 0 0 16c3.4 0 6.8-2.6 11-8zm0 0c4.2 5.4 7.6 8 11 8a8 8 0 0 0 0-16c-3.4 0-6.8 2.6-11 8z" />
                  </svg>
                  <span className={`${reveal.label} ${reveal.labelAfter} ${styles.unlimitedWord}`}>Unlimited</span>
                </span>
              </p>
            ) : (
              <p className={styles.total}>{member.balance}</p>
            )}
            {member.free ? null : plan ? (
              <div className={styles.usage}>
                <p className={styles.usageText}>
                  <strong>{usedShare(plan.allowance, member.planPoints)}%</strong> of this month&apos;s {plan.allowance} points used
                </p>
                <span className={styles.usageBar} aria-hidden="true">
                  <span style={{ width: `${usedShare(plan.allowance, member.planPoints)}%` }} />
                </span>
                {member.paidPoints > 0 ? <p className={styles.detail}>Plus {member.paidPoints} bought points, used after the pass</p> : null}
              </div>
            ) : (
              <p className={styles.detail}>{member.planPoints} free points · {member.paidPoints} bought</p>
            )}
          </div>
          <div className={styles.planState}>
            {plan ? (
              <>
                <p><strong>{plan.name}</strong> · {plan.renews ? `renews, paid until ${plan.until}` : `until ${plan.until}`}</p>
                {ending ? (
                  <p className={styles.reminder}>
                    {plan.daysLeft <= 1 ? "Ends tomorrow." : `Ends in ${plan.daysLeft} days.`} Buy another month to keep the pass going.
                  </p>
                ) : null}
                {plan.renews ? (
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
            ) : member.free ? (
              // An account on the no-charge list spends no points, so the free monthly top-up does not apply.
              <p>No points needed on this account</p>
            ) : (
              <p>Free · {FREE_POINTS.monthlyTopUp} points each month</p>
            )}
          </div>
        </section>
      ) : null}

      {message ? <p className={styles.message} role="status">{message}</p> : null}
      {payments === "off" ? <p className={styles.message} role="status">Payments are not open yet.</p> : null}

      <section aria-labelledby="plans-title">
        <div className={styles.passesHead}>
          <h2 id="plans-title" className={styles.sectionTitle}>Passes</h2>
          <div className={styles.periodSwitch} role="group" aria-label="Pay for">
            {(["month", "year"] as const).map((value) => (
              <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>
                {value === "month" ? "Monthly" : "Yearly"}
              </button>
            ))}
          </div>
        </div>
        <ul className={`${styles.cards} ${styles.passCards}`}>
          <li className={styles.card}>
            <h3>Free</h3>
            <p className={styles.price}>{price(0).replace("≈ ", "")}</p>
            <ul className={styles.points}>
              <li>{FREE_POINTS.signup} points to start</li>
              <li>Topped up to {FREE_POINTS.monthlyTopUp} each month</li>
              <li>Laid-on previews always free</li>
            </ul>
          </li>
          {PASS_TIERS.map((tier) => {
            const product = planProduct(tier, period);
            const pass = PASSES[tier];
            const offer = OFFERS[product];
            return (
              <li key={tier} className={`${styles.card} ${tier === "plus" ? styles.featured : ""}`} data-current={plan?.tier === tier || undefined}>
                <h3>{pass.name}{plan?.tier === tier ? <span className={styles.currentTag}>Yours</span> : null}</h3>
                {/* A year: twelve months' price struck through above what it costs, the saving small below
                    (owner, 2026-11-23). */}
                {period === "year" ? <p className={styles.was}><s>{price(pass.month * 12)}</s></p> : null}
                <p className={styles.price}>{price(offer.priceNtd)}<span>/{period}</span></p>
                {period === "year" ? (
                  <p className={styles.saving}>
                    Save {price(pass.month * 12 - offer.priceNtd).replace("≈ ", "")} · {Math.round((1 - offer.priceNtd / (pass.month * 12)) * 100)}%
                  </p>
                ) : null}
                {charged(offer.priceNtd)}
                <ul className={styles.points}>
                  <li><strong>{pass.points} points</strong> every month{period === "year" ? " for 12 months" : ""}</li>
                  <li>About {Math.floor(pass.points / LOOK_POINTS)} looks a month</li>
                  <li>{price(Math.round((offer.priceNtd / (pass.points * (period === "year" ? 12 : 1))) * 100) / 100)} a point</li>
                  <li>Filled up again each month</li>
                  <li>Paid once, never renewed by itself</li>
                </ul>
                {action(product, plan && !plan.renews ? `Add a ${period}` : `Buy a ${period}`)}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="packs-title">
        <h2 id="packs-title" className={styles.sectionTitle}>Point packs</h2>
        <p className={styles.sectionNote}>Bought points never expire and are used after your pass&apos;s points. A pass costs less a point.</p>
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

      {member && member.recent.length > 0 ? <PointsHistory entries={member.recent} /> : null}

      {review ? (
        <ReviewSheet
          product={review}
          member={member}
          price={price}
          charged={currency !== null}
          busy={busy === review}
          onClose={() => { if (!busy) setReview(null); }}
          onPay={(agreed) => void pay(review, agreed)}
        />
      ) : null}

      <footer className={styles.footer}>
        <p>
          Questions about points? See <Link href="/profile?section=guide">the guide</Link>.
        </p>
        <p>Payments are handled by ECPay. Card details are entered on ECPay&apos;s page and never reach us. Prices include tax.</p>
        {payments === "test" ? <p className={styles.test}>Test mode: ECPay&apos;s test environment, no real charge.</p> : null}
      </footer>
    </main>
  );
}
