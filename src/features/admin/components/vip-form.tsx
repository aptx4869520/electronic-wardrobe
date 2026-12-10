"use client";

import { useId, useState, useTransition } from "react";
import { CheckIcon, PlusIcon } from "@/components/icons/action-icons";
import { giveVip, takeVipBack } from "@/features/admin/actions/vip";
import type { MemberVip } from "@/features/admin/members";
import { VIP, vipPackPoints } from "@/features/credits/pricing";
import { formatNtd } from "@/features/payments/local-prices";
import { useMessages } from "@/i18n/client";
import styles from "@/features/admin/components/members-list.module.css";

// In days; the longest is VIP.maxDays.
const PERIODS = [7, 30, 90, 180, 365] as const;
// The pack the preview line is worked out for.
const EXAMPLE_NTD = 900;
const FEE_STEP = 5;
const CAP_STEP = 500;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const MinusIcon = () => <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 12h12" /></svg>;
const StopIcon = () => <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="8" /><path d="M6.5 6.5l11 11" /></svg>;

export function TipButton({ label, className = "", children, ...button }: { readonly label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} className={`${styles.icon} ${className}`} {...button}>
      {children}
      <span className={styles.tip} aria-hidden="true">{label}</span>
    </button>
  );
}

// Giving, changing or taking back one member's VIP (ADR 0110), opened inside their row.
export function VipForm({ memberId, vip, readAt, day, onDone }: {
  readonly memberId: string;
  readonly vip: MemberVip | null;
  readonly readAt: string;
  readonly day: (iso: string) => string;
  readonly onDone: (given: boolean) => void;
}) {
  const t = useMessages().people.members;
  const noteId = useId();
  // A member who has VIP keeps their end unless another is chosen, so a new fee does not move it.
  const [days, setDays] = useState<number | null>(vip ? null : 30);
  const [fee, setFee] = useState(vip?.feePercent ?? VIP.feePercent);
  const [cap, setCap] = useState(vip?.monthlyCapNtd ?? VIP.monthlyCapNtd);
  const [note, setNote] = useState(vip?.note ?? "");
  const [sure, setSure] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const ends = days === null && vip ? vip.endsAt : new Date(new Date(readAt).getTime() + (days ?? 30) * 86_400_000).toISOString();

  function submit(act: () => Promise<{ readonly ok: boolean }>, given: boolean) {
    setFailed(false);
    startTransition(async () => {
      const result = await act().catch(() => ({ ok: false }));
      if (result.ok) onDone(given);
      else setFailed(true);
    });
  }

  return (
    <form
      className={styles.form}
      aria-busy={pending}
      onSubmit={(event) => {
        event.preventDefault();
        submit(() => giveVip(memberId, { days, feePercent: fee, monthlyCapNtd: cap, note }), true);
      }}
    >
      <div className={styles.field}>
        <span>{t.period}</span>
        <div className={styles.periods} role="group" aria-label={t.period}>
          {vip ? <button type="button" aria-pressed={days === null} onClick={() => setDays(null)}>{t.keepEnd}</button> : null}
          {PERIODS.map((value) => (
            <button key={value} type="button" aria-pressed={days === value} aria-label={vip ? t.fromToday(t.days(value)) : undefined} onClick={() => setDays(value)}>{t.days(value)}</button>
          ))}
        </div>
      </div>
      <div className={styles.field}>
        <span>{t.fee}</span>
        <div className={styles.stepper}>
          <TipButton label={t.lessFee} disabled={fee <= 0} onClick={() => setFee(clamp(fee - FEE_STEP, 0, VIP.maxFeePercent))}><MinusIcon /></TipButton>
          <output>{fee}%</output>
          <TipButton label={t.moreFee} disabled={fee >= VIP.maxFeePercent} onClick={() => setFee(clamp(fee + FEE_STEP, 0, VIP.maxFeePercent))}><PlusIcon /></TipButton>
        </div>
      </div>
      <div className={styles.field}>
        <span>{t.cap}</span>
        <div className={styles.stepper}>
          <TipButton label={t.lessCap} disabled={cap <= CAP_STEP} onClick={() => setCap(clamp(cap - CAP_STEP, CAP_STEP, VIP.maxCapNtd))}><MinusIcon /></TipButton>
          <output>{formatNtd(cap)}</output>
          <TipButton label={t.moreCap} disabled={cap >= VIP.maxCapNtd} onClick={() => setCap(clamp(cap + CAP_STEP, CAP_STEP, VIP.maxCapNtd))}><PlusIcon /></TipButton>
          {vip ? <small>{t.spent(formatNtd(vip.spentNtd))}</small> : null}
        </div>
      </div>
      <div className={styles.field}>
        <label htmlFor={noteId}>{t.note}</label>
        <input id={noteId} className={styles.note} value={note} maxLength={VIP.maxNote} placeholder={t.notePlaceholder} onChange={(event) => setNote(event.target.value)} />
      </div>
      <div className={styles.end}>
        <p role="status" data-failed={failed || undefined}>
          {failed ? t.failed : sure ? t.revokeAsk : t.preview(day(ends), formatNtd(EXAMPLE_NTD), vipPackPoints(EXAMPLE_NTD, fee))}
        </p>
        {vip ? (
          <TipButton label={sure ? t.revokeSure : t.revoke} className={styles.danger} data-sure={sure || undefined} disabled={pending}
            onClick={() => (sure ? submit(() => takeVipBack(memberId), false) : setSure(true))}><StopIcon /></TipButton>
        ) : null}
        <TipButton type="submit" label={vip ? t.update : t.give} className={styles.go} disabled={pending}><CheckIcon /></TipButton>
      </div>
    </form>
  );
}
