import Image from "next/image";
import Link from "next/link";
import { BackIcon, ForwardIcon } from "@/components/icons/action-icons";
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

// A friend's pages (ADR 0023, 0030; visitor framing 2026-10-24). The pieces and looks use the same
// components as the member's own, so the frame says whose they are: a bar that stays under the site
// header on every view (Visiting, their name, the views, and the way back to one's own closet), and on
// Closet a card with their picture, bio, counts and whether sharing goes both ways. Looks and Suggest
// fill the screen below the bar, so they get the bar alone.
export function FriendTabs({ friend, current }: { readonly friend: VisitedFriend; readonly current: FriendView }) {
  return (
    <>
      <nav className={styles.bar} aria-label={`${friend.name}'s wardrobe`}>
        <span className={styles.who}>
          <span className={styles.visiting}>Visiting</span>
          <Avatar friend={friend} size={26} />
          <span className={styles.barName}>{friend.name}</span>
        </span>
        <span className={styles.tabs}>
          {TABS.map((tab) => (
            <Link key={tab.view} href={friendHref(friend.userId, tab.view)} aria-current={tab.view === current ? "page" : undefined}>
              {tab.label}
            </Link>
          ))}
        </span>
        <Link href="/closet" className={`${styles.home} ${reveal.reveal}`} aria-label="Back to my closet">
          <BackIcon />
          <span className={`${reveal.label} ${reveal.labelAfter}`}>My closet</span>
        </Link>
      </nav>
      {current === "closet" ? (
        <header className={styles.card}>
          <Avatar friend={friend} size={72} />
          <div className={styles.cardCopy}>
            <h1>{friend.name}</h1>
            {friend.bio ? <p className={styles.bio}>{friend.bio}</p> : null}
            <p className={styles.meta}>
              <span>{friend.pieces} {friend.pieces === 1 ? "piece" : "pieces"}</span>
              <span>{friend.looks} {friend.looks === 1 ? "look" : "looks"}</span>
              <span className={styles.sharing} data-both={friend.iShare || undefined}>
                {friend.iShare ? "You share with each other" : "They share with you · yours is private to them"}
              </span>
            </p>
          </div>
          <Link href={friendHref(friend.userId, "suggest")} className={styles.suggest}>
            Suggest a look
            <ForwardIcon />
          </Link>
        </header>
      ) : null}
    </>
  );
}
