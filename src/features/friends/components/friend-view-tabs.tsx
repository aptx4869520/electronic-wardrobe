"use client";

import { motion } from "motion/react";
import { friendHref, useVisit, type FriendView } from "@/features/friends/components/visit-frame";
import { useMessages } from "@/i18n/client";
import styles from "@/features/friends/components/friend-tabs.module.css";

// A spring that overshoots a touch, so the pill flows over and settles (owner, 2026-10-24).
const FLOW = { type: "spring", stiffness: 420, damping: 24, mass: 0.8 } as const;

// A friend's three views with one dark pill that slides to the view pressed. They are real links (a
// new tab or a copied address still works); a plain press switches in the page (VisitFrame).
export function FriendViewTabs() {
  const visit = useVisit();
  const t = useMessages().people.friends.visit;
  const tabs: readonly { readonly view: FriendView; readonly label: string }[] = [
    { view: "closet", label: t.tabCloset },
    { view: "looks", label: t.tabLooks },
    { view: "suggest", label: t.tabSuggest },
  ];
  if (!visit) return null;
  return (
    <span className={styles.tabs}>
      {tabs.map((tab) => {
        const shown = tab.view === visit.view;
        return (
          <a
            key={tab.view}
            href={friendHref(visit.userId, tab.view)}
            aria-current={shown ? "page" : undefined}
            data-shown={shown || undefined}
            onClick={(event) => {
              if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              visit.show(tab.view);
            }}
          >
            {shown ? <motion.span layoutId="friend-view-pill" className={styles.pill} transition={FLOW} aria-hidden="true" /> : null}
            <span className={styles.tabLabel}>{tab.label}</span>
          </a>
        );
      })}
    </span>
  );
}
