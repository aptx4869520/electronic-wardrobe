"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useMessages } from "@/i18n/client";
import styles from "@/features/profile/components/profile-shell.module.css";
import { MEMBERS_SECTION, PROFILE_SECTIONS, type ProfileSection } from "@/features/profile/sections";

// The profile's side menu (ADR 0031). The current section sits on a pill that slides to the next.
export function ProfileNav({ current, counts, showMembers = false }: {
  readonly current: ProfileSection;
  readonly counts: Partial<Record<ProfileSection, number>>;
  // Administrators also see Members (ADR 0097); the page checks on the server as well.
  readonly showMembers?: boolean;
}) {
  const messages = useMessages().people.profile;
  const t = messages.nav;
  const sections = showMembers ? [...PROFILE_SECTIONS, MEMBERS_SECTION] : PROFILE_SECTIONS;
  return (
    <nav className={styles.nav} aria-label={t.sections}>
      {sections.map((section) => (
        <Link
          key={section.id}
          href={section.id === "overview" ? "/profile" : `/profile?section=${section.id}`}
          aria-current={section.id === current ? "page" : undefined}
          onClick={(event) => {
            if (event.detail > 0) event.currentTarget.blur();
          }}
        >
          {section.id === current ? (
            <motion.span className={styles.navActive} layoutId="profile-nav" transition={{ type: "spring", stiffness: 420, damping: 36 }} />
          ) : null}
          <span className={styles.navLabel}>{messages.titles[section.id]}</span>
          {counts[section.id] ? <span className={styles.navCount}>{counts[section.id]}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
