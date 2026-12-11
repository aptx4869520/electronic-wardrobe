"use client";

import Image from "next/image";
import { useId, useState } from "react";
import { InfinityIcon, LinkIcon, PlusIcon } from "@/components/icons/action-icons";
import { TipButton, VipForm } from "@/features/admin/components/vip-form";
import { groupMembers, type MemberRow, type MemberVip } from "@/features/admin/members";
import { formatInviteCode } from "@/features/friends/invite-code";
import { MessageIcon, MessageLink } from "@/features/messages/components/chat-dock";
import { LinkedMethods } from "@/features/profile/components/linked-methods";
import { MaskedEmail } from "@/features/profile/components/masked-email";
import { useLocale, useMessages } from "@/i18n/client";
import styles from "@/features/admin/components/members-list.module.css";

// The ring turns to the warning colour this many days before VIP ends.
const SOON_DAYS = 7;
const RING_LENGTH = 2 * Math.PI * 18;

const SealIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3l2.2 1.7 2.8-.1.8 2.7 2.3 1.6-1 2.6 1 2.6-2.3 1.6-.8 2.7-2.8-.1L12 20l-2.2-1.7-2.8.1-.8-2.7-2.3-1.6 1-2.6-1-2.6 2.3-1.6.8-2.7 2.8.1z" />
    <path d="M9 11.6l2 2 4-4" />
  </svg>
);

// Into a door: the day they joined. A clock turning back: the last time they came in.
const JoinedIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h5v16h-5M4 12h11M11 8l4 4-4 4" /></svg>;
const LastInIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9A8 8 0 1 1 4 12M4 4.5V9h4.5M12 8v4.5l3 1.8" /></svg>;

// A day behind its icon, which says its name on hover, and the exact time under it when there is one.
function Day({ label, children, icon, exact }: { readonly label: string; readonly children: string; readonly icon: React.ReactNode; readonly exact?: string }) {
  return (
    <p className={styles.day}>
      <span role="img" aria-label={exact ? `${label} ${exact}` : label}>{icon}</span>
      {children}
      <span className={styles.tip} aria-hidden="true">{label}{exact ? <span>{exact}</span> : null}</span>
    </p>
  );
}

// How much of the VIP period is left, around the member's picture.
function Ring({ vip }: { readonly vip: MemberVip }) {
  const share = Math.min(1, Math.max(0, vip.daysLeft / vip.totalDays));
  return (
    <svg className={styles.ring} data-soon={vip.daysLeft <= SOON_DAYS || undefined} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18" />
      <circle cx="20" cy="20" r="18" strokeDasharray={RING_LENGTH} strokeDashoffset={RING_LENGTH * (1 - share)} />
    </svg>
  );
}

// Profile → Members, for administrators (ADR 0097, 0110): VIP on top, the soonest to end first, then
// everyone else, newest first. A row opens in place to give, change or take back VIP and to show who came
// in with that member's referral code.
export function MembersList({ members, readAt }: { readonly members: readonly MemberRow[]; readonly readAt: string }) {
  const t = useMessages().people.members;
  const locale = useLocale();
  const [open, setOpen] = useState<string | null>(null);
  const [said, setSaid] = useState("");
  const baseId = useId();
  const day = (iso: string) =>
    new Intl.DateTimeFormat(locale === "zh-TW" ? "zh-TW" : "en-GB", { timeZone: "Asia/Taipei", day: "2-digit", month: locale === "zh-TW" ? "2-digit" : "short", year: "numeric" }).format(new Date(iso));
  const moment = (iso: string) =>
    new Intl.DateTimeFormat(locale === "zh-TW" ? "zh-TW" : "en-GB", { timeZone: "Asia/Taipei", day: "2-digit", month: locale === "zh-TW" ? "2-digit" : "short", year: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date(iso));
  const { vip, others } = groupMembers(members);

  const row = (member: MemberRow) => {
    const name = member.displayName ?? t.notOpened;
    const grant = member.unlimited ? null : member.vip;
    const isOpen = open === member.id;
    const panelId = `${baseId}-${member.id}`;
    const canGrant = member.appUserId !== null && !member.unlimited;
    const canOpen = canGrant || member.referred.length > 0;
    const toggle = () => setOpen(isOpen ? null : member.id);
    return (
      // Keyed by the grant as well, so the form starts from the new terms after a change.
      <li key={`${member.id}:${grant?.endsAt ?? ""}:${grant?.feePercent ?? ""}:${grant?.monthlyCapNtd ?? ""}`} className={styles.row} data-vip={grant ? true : undefined} data-open={isOpen || undefined}>
        {/* Anywhere on the row opens it with a pointer; the button is what keyboards and screen readers use. */}
        <div
          className={styles.head}
          data-opens={canOpen || undefined}
          onClick={(event) => { if (canOpen && !(event.target as Element).closest("button, a")) toggle(); }}
        >
          <span className={styles.face}>
            {member.avatarUrl ? (
              <Image src={member.avatarUrl} alt="" width={40} height={40} className={styles.avatar} unoptimized />
            ) : (
              <span className={styles.avatar} aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
            )}
            {grant ? <Ring vip={grant} /> : null}
          </span>
          <div className={styles.who}>
            <p className={styles.name}>{name}</p>
            <p className={styles.email}>{member.email ? <MaskedEmail email={member.email} /> : t.noEmail}</p>
            {grant?.note ? <p className={styles.email}>{grant.note}</p> : null}
            {member.referredBy ? (
              <p className={styles.referral}><LinkIcon /><span>{t.cameWith(member.referredBy.name, formatInviteCode(member.referredBy.code))}</span></p>
            ) : null}
          </div>
          <div className={styles.facts}>
            <div className={styles.lead}>
              {grant ? (
                <p className={styles.left} data-soon={grant.daysLeft <= SOON_DAYS || undefined}>{t.until(day(grant.endsAt))}<strong>{t.daysLeft(grant.daysLeft)}</strong></p>
              ) : <LinkedMethods methods={member.providers} />}
            </div>
            <div className={styles.days}>
              <Day label={t.joined} icon={<JoinedIcon />}>{day(member.joinedAt)}</Day>
              <Day label={t.lastIn} icon={<LastInIcon />} exact={member.lastSignInAt ? moment(member.lastSignInAt) : undefined}>{member.lastSignInAt ? day(member.lastSignInAt) : "—"}</Day>
              <p className={styles.holds}>
                <span>{member.pieces === null ? t.noCloset : t.pieces(member.pieces)}</span>
                {member.unlimited
                  ? <span role="img" aria-label={t.unlimited} className={styles.endless}><InfinityIcon width={15} /></span>
                  : member.points === null ? null : <span>{t.points(member.points)}</span>}
              </p>
            </div>
          </div>
          <div className={styles.actions}>
            {member.appUserId ? (
              <MessageLink person={{ id: member.appUserId, name, avatarUrl: member.avatarUrl, characterUrl: null }} className={styles.message} label={t.message}>
                <MessageIcon size={20} />
              </MessageLink>
            ) : null}
            {canOpen ? (
              <TipButton
                label={grant ? t.change : canGrant ? t.make : t.brought(member.referred.length)}
                className={styles.toggle}
                data-on={grant ? true : undefined}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={toggle}
              >
                {grant ? <SealIcon /> : canGrant ? <PlusIcon /> : <LinkIcon />}
              </TipButton>
            ) : null}
          </div>
        </div>
        <div className={styles.grow} id={panelId}>
          <div>
            <div className={styles.panel}>
              {member.referred.length > 0 ? (
                <div className={styles.field}>
                  <span>{t.brought(member.referred.length)}</span>
                  <ul className={styles.brought}>
                    {member.referred.map((person) => <li key={person.id}><strong>{person.name}</strong> {day(person.joinedAt)}</li>)}
                  </ul>
                </div>
              ) : null}
              {canGrant && member.appUserId ? (
                <VipForm
                  memberId={member.appUserId}
                  vip={grant}
                  readAt={readAt}
                  day={day}
                  onDone={(given) => {
                    setOpen(null);
                    setSaid(given ? t.saidGiven(name) : t.saidRevoked(name));
                  }}
                />
              ) : null}
            </div>
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className={styles.list}>
      <p className={styles.summary} role="status">{said || (vip.length > 0 ? t.count(members.length) : "")}</p>
      {vip.length > 0 ? (
        <section aria-labelledby={`${baseId}-vip`}>
          <h2 id={`${baseId}-vip`} className={styles.group}>VIP<small>{t.people(vip.length)}</small></h2>
          <ul className={styles.rows}>{vip.map(row)}</ul>
        </section>
      ) : null}
      <section aria-labelledby={`${baseId}-others`}>
        <h2 id={`${baseId}-others`} className={styles.group}>{vip.length > 0 ? t.others : t.all}<small>{t.people(others.length)}</small></h2>
        <ul className={`${styles.rows} ${styles.plain}`}>{others.map(row)}</ul>
      </section>
    </div>
  );
}
