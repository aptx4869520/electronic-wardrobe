"use client";

import { motion } from "motion/react";
import Link from "next/link";
import styles from "@/features/profile/components/profile-shell.module.css";

export type ProfileSection = "overview" | "details" | "friends" | "suggestions" | "privacy" | "account";

export const PROFILE_SECTIONS: readonly { readonly id: ProfileSection; readonly label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "details", label: "Profile" },
  { id: "friends", label: "Friends" },
  { id: "suggestions", label: "Suggestions" },
  { id: "privacy", label: "Privacy" },
  { id: "account", label: "Account" },
];

// The profile's side menu (ADR 0031). The current section sits on a pill that slides to the next.
export function ProfileNav({ current, counts }: {
  readonly current: ProfileSection;
  readonly counts: Partial<Record<ProfileSection, number>>;
}) {
  return (
    <nav className={styles.nav} aria-label="Profile sections">
      {PROFILE_SECTIONS.map((section) => (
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
          <span className={styles.navLabel}>{section.label}</span>
          {counts[section.id] ? <span className={styles.navCount}>{counts[section.id]}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
