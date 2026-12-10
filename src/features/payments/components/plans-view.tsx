"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { requireFilled } from "@/components/required-field/required-field";
import { FREE_POINTS, OFFERS, PACKS, PASS_TIERS, PASSES, PLANS, planProduct, POINT_COST, priceFor, TIER_LIMITS, vipPackPoints, type MemberTier, type Product } from "@/features/credits/pricing";
import { cancelPlan, startCheckout } from "@/features/payments/actions/payments";
import { formatLocal, formatNtd } from "@/features/payments/local-prices";
import type { PlanEntryView, PlansPageData } from "@/features/payments/plans-data";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { useMessages } from "@/i18n/client";
import type { Messages } from "@/i18n/messages";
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
// The line's words come from the dictionary; its key is "reason:reference" (see plans-data), so what a
// spend or refund was for is read from the reference. An unknown reason keeps the server's own words.
function entryLabel(entry: PlanEntryView, t: Messages["account"]["plans"]): string {
  const [reason, ...rest] = entry.key.split(":");
  const reference = rest.join(":");
  const what = entry.kind === "photo-tool" ? (t.entry.photoTool) : reference.startsWith("upload:") ? t.entry.upload
    : reference.startsWith("touchup:") ? t.entry.touchup
      : reference.startsWith("character:") ? t.entry.character
        : reference.startsWith("ai-pick:") ? t.entry.aiPick
        : entry.kind === "video" ? t.entry.video
        : entry.kind === "scene" ? t.entry.scene
        : t.entry.tryOn;
  switch (reason) {
    case "signup_grant": return t.entry.signup_grant;
    case "monthly_grant": return t.entry.monthly_grant;
    case "subscription_grant": return t.entry.subscription_grant;
    case "purchase": return t.entry.purchase;
    case "adjustment": return t.entry.adjustment;
    case "referral_bonus": return t.entry.referral_bonus;
    case "refund": return t.entry.givenBack(what);
    case "spend": return what;
    default: return entry.label;
  }
}

function PointsHistory({ entries }: { readonly entries: readonly PlanEntryView[] }) {
  const t = useMessages().account.plans;
  const days: { date: string; entries: PlanEntryView[] }[] = [];
  for (const entry of entries) {
    const last = days.at(-1);
    if (last?.date === entry.date) last.entries.push(entry);
    else days.push({ date: entry.date, entries: [entry] });
  }
  return (
    <section aria-labelledby="history-title" className={styles.history}>
      <h2 id="history-title" className={styles.sectionTitle}>{t.history}</h2>
      <div className={styles.historyCard}>
        {days.map((day) => (
          <div key={day.date} className={styles.day}>
            <h3 className={styles.dayDate}>{day.date}</h3>
            <ul>
              {day.entries.map((entry) => (
                <li key={entry.key}>
                  <span>{entryLabel(entry, t)}</span>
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

// The points a pack gives this member: a VIP's are worked out from its price (ADR 0110). The order is
// worked out again on the server.
const packPointsFor = (pack: { readonly priceNtd: number; readonly points: number }, member: PlansPageData["member"]) =>
  member?.vip ? vipPackPoints(pack.priceNtd, member.vip.feePercent) : pack.points;

// What the member is about to pay for, before the browser leaves for ECPay.
function ReviewSheet({ product, member, price, charged, busy, onClose, onPay, firstPass }: {
  readonly product: Product;
  readonly firstPass: boolean;
  readonly member: PlansPageData["member"];
  readonly price: (ntd: number) => string;
  readonly charged: boolean;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onPay: (agreed: boolean) => void;
}) {
  const t = useMessages().account.plans;
  const dialog = useRef<HTMLDialogElement>(null);
  const [agreed, setAgreed] = useState(false);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);
  const offer = OFFERS[product];
  const cost = priceFor(product, firstPass);
  const extends_ = offer.kind === "plan" && member?.plan && !member.plan.renews ? member.plan.until : null;
  const r = t.review;
  const rows: [string, string][] = offer.kind === "pack"
    ? [[r.youGet, t.packName(packPointsFor(offer, member))], [r.expiry, r.never]]
    : [
      [r.youGet, r.pointsEachMonth(PASSES[offer.tier].points, offer.period === "year")],
      [r.eachMonthLabel, r.filledUpAgain],
      [r.starts, extends_ ? r.afterCurrent(extends_) : r.today],
      [r.renewal, r.none],
      ...(cost !== offer.priceNtd ? [[r.offer, r.firstMonth(price(offer.priceNtd))] as [string, string]] : []),
    ];
  return (
    <dialog ref={dialog} className={styles.sheet} aria-labelledby="review-title" onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget && !busy) dialog.current?.close(); }}>
      <div className={styles.sheetBody}>
        <p className={styles.label}>{r.label}</p>
        <h2 id="review-title">{offer.kind === "pack" ? t.packName(packPointsFor(offer, member)) : t.planName(PASSES[offer.tier].name, offer.period)}</h2>
        <dl className={styles.summary}>
          {rows.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}
          <div className={styles.summaryTotal}>
            <dt>{r.total}</dt>
            <dd>{price(cost)}{charged ? <span>{t.chargedNtd(formatNtd(cost))}</span> : null}</dd>
          </div>
        </dl>
        <p className={styles.sheetNote}>{r.once}</p>
        <label className={styles.consent}>
          <input type="checkbox" required checked={agreed} disabled={busy} onChange={(event) => setAgreed(event.target.checked)} autoFocus />
          <span>
            {r.agreeBefore}<Link href="/terms" target="_blank">{r.terms}</Link>{r.agreeAfter}
          </span>
        </label>
        <div className={styles.sheetActions}>
          <button type="button" className={styles.quiet} disabled={busy} onClick={() => dialog.current?.close()}>{r.back}</button>
          <button type="button" className={styles.buy} disabled={busy} aria-busy={busy} onClick={() => { if (requireFilled(dialog.current)) onPay(agreed); }}>
            {busy ? r.goingToEcpay : r.pay(formatNtd(cost))}
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function PlansView({ member, signedIn, payments, currency }: PlansPageData) {
  const t = useMessages().account.plans;
  const checkoutMessages: Readonly<Record<string, string>> = t.checkout;
  // In another currency, an approximation beside the NT$ that is charged.
  const price = (ntd: number) => (currency ? formatLocal(ntd, currency) : formatNtd(ntd));
  const charged = (ntd: number) => (currency ? <p className={styles.detail}>{t.chargedNtd(formatNtd(ntd))}</p> : null);
  // A visitor has not bought a pass yet either, so they see the first-month price too.
  const firstPass = !member || member.firstPass;
  const cost = (product: Product) => priceFor(product, firstPass);
  // What a tier lets a member keep (ADR 0102).
  const holds = (tier: MemberTier) => {
    const room = TIER_LIMITS[tier];
    return room.pieces === null || room.packingLists === null || room.wishes === null ? t.holdsAll : t.holds(room.pieces, room.packingLists, room.wishes);
  };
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
    setMessage(checkoutMessages[result.status] ?? t.checkout.unavailable);
  }

  async function cancel() {
    setCanceling(true);
    const result = await cancelPlan().catch(() => ({ status: "unavailable" as const }));
    setCanceling(false);
    setConfirmCancel(false);
    setMessage(result.status === "canceled"
      ? t.canceled
      : result.status === "no-plan" ? t.noPlan : t.cancelFailed);
  }

  // A visitor signs in first; then the same button buys.
  function action(product: Product, label: string, overCap = false) {
    if (!signedIn) return <Link className={styles.buy} href={`/login?next=${encodeURIComponent("/plans")}`}>{t.signInToBuy}</Link>;
    const disabled = overCap || payments === "off" || busy !== null || (PLANS.some((offer) => offer.product === product) && renewing);
    return (
      <button type="button" className={styles.buy} disabled={disabled} onClick={() => { setMessage(""); setReview(product); }}>
        {label}
      </button>
    );
  }

  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <h1>{t.title}</h1>
        <p>
          {t.intro(LOOK_POINTS)}
        </p>
      </header>

      {member ? (
        <section className={styles.balance} aria-labelledby="balance-title">
          <div className={styles.balanceHeader}>
            <h2 id="balance-title" className={styles.label}>{t.yourPoints}</h2>
            {plan || member.free || member.vip ? (
              <p className={styles.currentPlan}>{member.free || member.vip ? "VIP" : plan ? PASSES[plan.tier].name : null}</p>
            ) : null}
          </div>
          <div>
            {member.free ? (
              // An infinity mark, its word opening on hover or focus (owner, 2026-11-22): the word at
              // the size of a number filled the card.
              <p className={styles.total}>
                <span className={`${styles.unlimited} ${reveal.reveal}`} tabIndex={0}>
                  <svg viewBox="0 0 48 24" width="56" height="28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
                    <path d="M24 12c-4.2-5.4-7.6-8-11-8a8 8 0 0 0 0 16c3.4 0 6.8-2.6 11-8zm0 0c4.2 5.4 7.6 8 11 8a8 8 0 0 0 0-16c-3.4 0-6.8 2.6-11 8z" />
                  </svg>
                  <span className={`${reveal.label} ${reveal.labelAfter} ${styles.unlimitedWord}`}>{t.unlimited}</span>
                </span>
              </p>
            ) : (
              <p className={styles.total}>{member.balance}</p>
            )}
            {member.free ? null : plan ? (
              <div className={styles.usage}>
                <p className={styles.usageText}>
                  <strong>{usedShare(plan.allowance, member.planPoints)}%</strong>{t.usedRest(plan.allowance)}
                </p>
                <span className={styles.usageBar} aria-hidden="true">
                  <span style={{ width: `${usedShare(plan.allowance, member.planPoints)}%` }} />
                </span>
                {member.paidPoints > 0 ? <p className={styles.detail}>{t.boughtAfterPass(member.paidPoints)}</p> : null}
              </div>
            ) : (
              <p className={styles.detail}>{t.freeAndBought(member.planPoints, member.paidPoints)}</p>
            )}
          </div>
          <div className={styles.planState}>
            {member.vip ? <p>{t.vipUntil(member.vip.until)}</p> : null}
            {plan ? (
              <>
                <p>{member.vip ? `${PASSES[plan.tier].name} · ` : ""}{t.planUntil(plan.renews, plan.until)}</p>
                {ending ? (
                  <p className={styles.reminder}>
                    {plan.daysLeft <= 1 ? t.endsTomorrow : t.endsInDays(plan.daysLeft)} {t.buyAnotherMonth}
                  </p>
                ) : null}
                {plan.renews ? (
                  confirmCancel ? (
                    <div className={styles.confirm}>
                      <span>{t.stopRenewingAsk}</span>
                      <button type="button" className={styles.danger} disabled={canceling} onClick={() => void cancel()}>
                        {canceling ? t.cancelling : t.stopRenewing}
                      </button>
                      <button type="button" disabled={canceling} onClick={() => setConfirmCancel(false)}>{t.keepPlan}</button>
                    </div>
                  ) : (
                    <button type="button" className={styles.quiet} onClick={() => setConfirmCancel(true)}>{t.cancelPlan}</button>
                  )
                ) : null}
              </>
            ) : member.free ? (
              // An account on the no-charge list spends no points, so the free monthly top-up does not apply.
              <p>{t.noPointsNeeded}</p>
            ) : (
              <p>{t.freeMonthly(FREE_POINTS.monthlyTopUp)}</p>
            )}
          </div>
        </section>
      ) : null}

      {message ? <p className={styles.message} role="status">{message}</p> : null}
      {payments === "off" ? <p className={styles.message} role="status">{t.paymentsNotOpen}</p> : null}

      <section aria-labelledby="plans-title">
        <div className={styles.passesHead}>
          <h2 id="plans-title" className={styles.sectionTitle}>{t.passes}</h2>
          <div className={styles.periodSwitch} role="group" aria-label={t.payFor}>
            {(["month", "year"] as const).map((value) => (
              <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>
                {value === "month" ? t.monthly : t.yearly}
              </button>
            ))}
          </div>
        </div>
        <ul className={`${styles.cards} ${styles.passCards}`}>
          <li className={styles.card}>
            <h3>{t.free}</h3>
            <p className={styles.price}>{price(0).replace("≈ ", "")}</p>
            <ul className={styles.points}>
              <li>{t.pointsToStart(FREE_POINTS.signup)}</li>
              <li>{t.toppedUp(FREE_POINTS.monthlyTopUp)}</li>
              <li>{t.previewsFree}</li>
              <li>{holds("free")}</li>
            </ul>
          </li>
          {PASS_TIERS.map((tier) => {
            const product = planProduct(tier, period);
            const pass = PASSES[tier];
            const offer = OFFERS[product];
            return (
              <li key={tier} className={`${styles.card} ${tier === "plus" ? styles.featured : ""}`} data-current={plan?.tier === tier || undefined}>
                <h3>{pass.name}{plan?.tier === tier ? <span className={styles.currentTag}>{t.yours}</span> : null}</h3>
                {/* Keep the yearly discount beside the struck-through twelve-month price. */}
                {period === "year" ? (
                  <p className={styles.was}>
                    <s>{price(pass.month * 12)}</s>
                    <span className={styles.saving}>−{Math.round((1 - offer.priceNtd / (pass.month * 12)) * 100)}%</span>
                  </p>
                ) : null}
                {/* The first-month offer (ADR 0102) in the same way: the usual price struck through above. */}
                {cost(product) !== offer.priceNtd ? <p className={styles.was}><s>{price(offer.priceNtd)}</s></p> : null}
                <p className={styles.price}>{price(cost(product))}<span>{t.perPeriod[period]}</span></p>
                {cost(product) !== offer.priceNtd ? <p className={styles.saving}>{t.firstMonth}</p> : null}
                {charged(cost(product))}
                <ul className={styles.points}>
                  <li>{t.grantBefore}<strong>{t.pointsAmount(pass.points)}</strong>{t.everyMonth(period === "year")}</li>
                  <li>{t.looksAMonth(Math.floor(pass.points / LOOK_POINTS))}</li>
                  <li>{t.aPoint(price(Math.round((offer.priceNtd / (pass.points * (period === "year" ? 12 : 1))) * 100) / 100))}</li>
                  <li>{t.filledUp}</li>
                  <li>{holds(tier)}</li>
                  <li>{t.paidOnce}</li>
                </ul>
                {action(product, plan && !plan.renews ? t.addPeriod(period) : t.buyPeriod(period))}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="packs-title">
        <h2 id="packs-title" className={styles.sectionTitle}>{t.packs}</h2>
        <p className={styles.sectionNote}>{member?.vip ? t.vipPacks(formatNtd(member.vip.leftNtd)) : t.packsNote}</p>
        <ul className={styles.cards}>
          {PACKS.map((pack) => {
            const points = packPointsFor(pack, member);
            return (
              <li key={pack.product} className={styles.card}>
                <h3>{t.packName(points)}</h3>
                {points !== pack.points ? <p className={styles.was}><s>{t.packName(pack.points)}</s><span className={styles.saving}>VIP</span></p> : null}
                <p className={styles.price}>{price(pack.priceNtd)}</p>
                <p className={styles.detail}>
                  {currency ? t.chargedThen(formatNtd(pack.priceNtd)) : ""}{t.aPoint(price(Math.round((pack.priceNtd / points) * 10) / 10))}
                </p>
                {action(pack.product, t.buy, member?.vip ? pack.priceNtd > member.vip.leftNtd : false)}
              </li>
            );
          })}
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
          firstPass={firstPass}
        />
      ) : null}

      <footer className={styles.footer}>
        <p>
          {t.guideBefore}<Link href="/profile?section=guide">{t.guide}</Link>{t.guideAfter}
        </p>
        <p>{t.payments}</p>
        {payments === "test" ? <p className={styles.test}>{t.testMode}</p> : null}
      </footer>
    </main>
  );
}
