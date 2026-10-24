"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import styles from "@/features/friends/components/friend-tabs.module.css";

export type FriendView = "closet" | "looks" | "suggest";

const TABS: readonly { readonly view: FriendView; readonly label: string }[] = [
  { view: "closet", label: "Closet" },
  { view: "looks", label: "Looks" },
  { view: "suggest", label: "Suggest a look" },
];

// A spring that overshoots a touch, so the pill flows over and settles (owner, 2026-10-24).
const FLOW = { type: "spring", stiffness: 420, damping: 24, mass: 0.8 } as const;

export function friendHref(userId: string, view: FriendView) {
  return `/friends?user=${encodeURIComponent(userId)}${view === "closet" ? "" : `&view=${view}`}`;
}

// A friend's three views with one dark pill that slides to the view pressed. The pill moves at the
// press, not when the next view has arrived from the server, so it never seems to wait; once the page
// lands, the view it shows is the one marked.
export function FriendViewTabs({ userId, current }: { readonly userId: string; readonly current: FriendView }) {
  // The view pressed while on `from`; forgotten as soon as the page is on another view.
  const [pressed, setPressed] = useState<{ readonly from: FriendView; readonly to: FriendView } | null>(null);
  const shown = pressed && pressed.from === current ? pressed.to : current;

  return (
    <span className={styles.tabs}>
      {TABS.map((tab) => (
        <Link
          key={tab.view}
          href={friendHref(userId, tab.view)}
          aria-current={tab.view === current ? "page" : undefined}
          data-shown={tab.view === shown || undefined}
          onClick={() => setPressed({ from: current, to: tab.view })}
        >
          {tab.view === shown ? <motion.span layoutId="friend-view-pill" className={styles.pill} transition={FLOW} aria-hidden="true" /> : null}
          <span className={styles.tabLabel}>{tab.label}</span>
        </Link>
      ))}
    </span>
  );
}
