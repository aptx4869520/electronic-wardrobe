import Image from "next/image";
import type { ReactNode } from "react";
import { ProfileNav } from "@/features/profile/components/profile-nav";
import type { ProfileSection } from "@/features/profile/sections";
import styles from "@/features/profile/components/profile-shell.module.css";

interface ProfileShellProps {
  readonly section: ProfileSection;
  readonly title: string;
  readonly displayName: string;
  readonly username: string | null;
  readonly avatarUrl: string | null;
  readonly counts: Partial<Record<ProfileSection, number>>;
  readonly showMembers?: boolean;
  readonly children: ReactNode;
}

// The signed-in member's page (ADR 0031): who they are and a side menu on the left, the chosen
// section on the right (stacked on phones).
export function ProfileShell({ section, title, displayName, username, avatarUrl, counts, showMembers = false, children }: ProfileShellProps) {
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
        <ProfileNav current={section} counts={counts} showMembers={showMembers} />
      </aside>
      <section className={styles.content} aria-labelledby="profile-section-title">
        <h1 id="profile-section-title">{title}</h1>
        {children}
      </section>
    </div>
  );
}
