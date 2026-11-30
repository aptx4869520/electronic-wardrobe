import Image from "next/image";
import Link from "next/link";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import type { ReactNode } from "react";
import { ProfileNav } from "@/features/profile/components/profile-nav";
import type { ProfileSection } from "@/features/profile/sections";
import { getMessages } from "@/i18n/server";
import styles from "@/features/profile/components/profile-shell.module.css";

interface ProfileShellProps {
  readonly section: ProfileSection;
  readonly title: string;
  readonly displayName: string;
  readonly username: string | null;
  readonly avatarUrl: string | null;
  readonly counts: Partial<Record<ProfileSection, number>>;
  readonly showMembers?: boolean;
  // The member's points, under their name (owner, 2026-11-22): a number, "unlimited", or null.
  readonly points?: number | "unlimited" | null;
  readonly planName?: string | null;
  // Something to show beside the title once, such as "Profile saved".
  readonly notice?: ReactNode;
  readonly children: ReactNode;
}

// The signed-in member's page (ADR 0031): who they are and a side menu on the left, the chosen
// section on the right (stacked on phones).
export async function ProfileShell({ section, title, displayName, username, avatarUrl, counts, showMembers = false, points = null, planName = null, notice = null, children }: ProfileShellProps) {
  const t = (await getMessages()).people.profile.shell;
  return (
    <div className={styles.shell}>
      <aside className={styles.side}>
        <div className={styles.identity}>
          {avatarUrl ? (
            <Image src={avatarUrl} alt="" width={48} height={48} className={styles.avatar} unoptimized />
          ) : (
            <span className={styles.avatar} aria-hidden="true">{displayName.slice(0, 1).toUpperCase()}</span>
          )}
          <div>
            <p className={styles.name}>{displayName}</p>
            {username ? <p className={styles.handle}>@{username}</p> : null}
          </div>
        </div>
        {/* Points in their own small block under the avatar, on every section (owner, 2026-11-22). */}
        {points !== null ? (
          <Link href="/plans" className={styles.pointsCard}>
            <span className={styles.pointsHeader}>
              <span className={styles.pointsLabel}>{t.points}</span>
              {planName ? <span className={styles.pointsPlan}>{planName}</span> : null}
            </span>
            {points === "unlimited" ? (
              <span className={`${styles.pointsValue} ${reveal.reveal}`}>
                <svg viewBox="0 0 48 24" width="30" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
                  <path d="M24 12c-4.2-5.4-7.6-8-11-8a8 8 0 0 0 0 16c3.4 0 6.8-2.6 11-8zm0 0c4.2 5.4 7.6 8 11 8a8 8 0 0 0 0-16c-3.4 0-6.8 2.6-11 8z" />
                </svg>
                <span className={`${reveal.label} ${reveal.labelAfter} ${styles.pointsWord}`}>{t.unlimited}</span>
              </span>
            ) : (
              <span className={styles.pointsValue}>{points}</span>
            )}
            <span className={styles.pointsMore}>
              {t.getMore}
              <svg className={styles.pointsArrow} viewBox="0 0 10 10" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M2 5h6M5.5 2.5 8 5 5.5 7.5" />
              </svg>
            </span>
          </Link>
        ) : null}
        <ProfileNav current={section} counts={counts} showMembers={showMembers} />
      </aside>
      <section className={styles.content} aria-labelledby="profile-section-title">
        <h1 id="profile-section-title">{title}{notice}</h1>
        {children}
      </section>
    </div>
  );
}
