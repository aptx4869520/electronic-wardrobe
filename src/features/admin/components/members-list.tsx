import Image from "next/image";
import type { MemberRow } from "@/features/admin/members";
import { MessageIcon, MessageLink } from "@/features/messages/components/chat-dock";
import { LinkedMethods } from "@/features/profile/components/linked-methods";
import { MaskedEmail } from "@/features/profile/components/masked-email";
import styles from "@/features/admin/components/members-list.module.css";

const day = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Taipei", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

// Profile → Members, for administrators (ADR 0097): one row per account, newest first. Addresses start
// half hidden, as on the member's own Settings.
export function MembersList({ members, messageLabel }: { readonly members: readonly MemberRow[]; readonly messageLabel: string }) {
  return (
    <div className={styles.list}>
      <p className={styles.summary}>{members.length} {members.length === 1 ? "member" : "members"}</p>
      <ul className={styles.rows}>
        {members.map((member) => {
          const name = member.displayName ?? "Not opened yet";
          return (
            <li key={member.id} className={styles.row}>
              {member.avatarUrl ? (
                <Image src={member.avatarUrl} alt="" width={40} height={40} className={styles.avatar} unoptimized />
              ) : (
                <span className={styles.avatar} aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
              )}
              <div className={styles.who}>
                <p className={styles.name}>{name}</p>
                <p className={styles.email}>{member.email ? <MaskedEmail email={member.email} /> : "No email"}</p>
              </div>
              <div className={styles.facts}>
                <LinkedMethods methods={member.providers} />
                <p>
                  Joined {day(member.joinedAt)}
                  {member.lastSignInAt ? <> · Last in {day(member.lastSignInAt)}</> : null}
                </p>
                <p>
                  {member.pieces === null ? "No closet yet" : `${member.pieces} ${member.pieces === 1 ? "piece" : "pieces"}`}
                  {" · "}
                  {member.unlimited ? "Unlimited points" : member.points === null ? "—" : `${member.points} points`}
                </p>
              </div>
              {member.appUserId ? (
                <MessageLink
                  person={{ id: member.appUserId, name, avatarUrl: member.avatarUrl, characterUrl: null }}
                  className={styles.message}
                  label={messageLabel}
                >
                  <MessageIcon size={20} />
                </MessageLink>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
