import Image from "next/image";
import type { ReactNode } from "react";
import Link from "next/link";
import { BackIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import styles from "@/features/friends/components/friend-tabs.module.css";

export type FriendView = "closet" | "looks" | "suggest";

const TABS: readonly { readonly view: FriendView; readonly label: string }[] = [
  { view: "closet", label: "Closet" },
  { view: "looks", label: "Looks" },
  { view: "suggest", label: "Suggest a look" },
];

export interface VisitedFriend {
  readonly userId: string;
  readonly name: string;
  readonly avatarUrl: string | null;
  readonly bio: string | null;
  // Whether the member shares their own wardrobe back.
  readonly iShare: boolean;
  readonly pieces: number;
  readonly looks: number;
}

function friendHref(userId: string, view: FriendView) {
  return `/friends?user=${encodeURIComponent(userId)}${view === "closet" ? "" : `&view=${view}`}`;
}

function Avatar({ friend, size }: { readonly friend: VisitedFriend; readonly size: number }) {
  return friend.avatarUrl ? (
    <Image src={friend.avatarUrl} alt="" width={size} height={size} className={styles.avatar} style={{ width: size, height: size }} unoptimized />
  ) : (
    <span className={styles.avatar} style={{ width: size, height: size, fontSize: size * 0.4 }} aria-hidden="true">
      {friend.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

// A friend's pages (ADR 0023, 0030; visitor framing 2026-10-24, ADR 0046 addendum). The pieces and
// looks use the same components as the member's own, so the frame says whose they are. The site's own
// header steps aside while visiting (app-shell CSS, keyed on data-visiting), and this bar takes its
// place: the way back to My closet, a Visiting tag with their picture and name, how much they keep and
// whether sharing goes both ways, and the three views. Below it the view fills the rest of the screen,
// so their pieces are the first thing seen.
export function FriendTabs({ friend, current, children }: {
  readonly friend: VisitedFriend;
  readonly current: FriendView;
  readonly children: ReactNode;
}) {
  return (
    <div className={styles.visit} data-visiting>
      <nav className={styles.bar} aria-label={`${friend.name}'s wardrobe`}>
        <Link href="/closet" className={`${styles.home} ${reveal.reveal}`} aria-label="Back to my closet">
          <BackIcon />
          <span className={`${reveal.label} ${reveal.labelAfter}`}>My closet</span>
        </Link>
        <span className={styles.who}>
          <span className={styles.visiting}>Visiting</span>
          <Avatar friend={friend} size={30} />
          <span className={styles.barName} title={friend.bio ?? undefined}>{friend.name}</span>
          <span className={styles.meta}>
            <span>{friend.pieces} {friend.pieces === 1 ? "piece" : "pieces"}</span>
            <span>{friend.looks} {friend.looks === 1 ? "look" : "looks"}</span>
            <span className={styles.sharing} data-both={friend.iShare || undefined}>
              {friend.iShare ? "Sharing both ways" : "Yours is private to them"}
            </span>
          </span>
        </span>
        {current === "closet" ? <span id="visit-view-toggle-slot" className={styles.viewSlot} /> : null}
        <span className={styles.tabs}>
          {TABS.map((tab) => (
            <Link key={tab.view} href={friendHref(friend.userId, tab.view)} aria-current={tab.view === current ? "page" : undefined}>
              {tab.label}
            </Link>
          ))}
        </span>
      </nav>
      <div className={styles.fill}>{children}</div>
    </div>
  );
}
