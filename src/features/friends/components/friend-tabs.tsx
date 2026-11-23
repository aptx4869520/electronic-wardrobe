import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { BackIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { FriendViewTabs } from "@/features/friends/components/friend-view-tabs";
import { VisitFrame, VisitViewSlot, VisitViews, type FriendView } from "@/features/friends/components/visit-frame";
import { getMessages } from "@/i18n/server";
import styles from "@/features/friends/components/friend-tabs.module.css";

export type { FriendView };

export interface VisitedFriend {
  readonly userId: string;
  readonly name: string;
  readonly avatarUrl: string | null;
  readonly bio: string | null;
  readonly pieces: number;
  readonly looks: number;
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

// A friend's pages (ADR 0023, 0030; visitor framing 2026-10-24, ADR 0046 addenda). The pieces and
// looks use the same components as the member's own, so the frame says whose they are. The site's own
// header steps aside while visiting (VisitFrame marks <html data-visiting>), and this bar takes its
// place: the way back to My closet, their picture and name, how much they keep, and the three views.
// All three views come from one read of their wardrobe and switch in the browser (VisitFrame).
export async function FriendTabs({ friend, initialView, closet, looks, suggest }: {
  readonly friend: VisitedFriend;
  readonly initialView: FriendView;
  readonly closet: ReactNode;
  readonly looks: ReactNode;
  readonly suggest: ReactNode;
}) {
  const t = (await getMessages()).people.friends.visit;
  return (
    <VisitFrame userId={friend.userId} initialView={initialView}>
      <nav className={styles.bar} aria-label={t.wardrobeOf(friend.name)}>
        <Link href="/closet" className={`${styles.home} ${reveal.reveal}`} aria-label={t.backAria}>
          <BackIcon />
          <span className={`${reveal.label} ${reveal.labelAfter}`}>{t.back}</span>
        </Link>
        <span className={styles.who}>
          <Avatar friend={friend} size={30} />
          <span className={styles.barName} title={friend.bio ?? undefined}>{friend.name}</span>
          <span className={styles.meta}>
            <span>{t.pieces(friend.pieces)}</span>
            <span>{t.looks(friend.looks)}</span>
          </span>
        </span>
        <VisitViewSlot />
        <FriendViewTabs />
      </nav>
      <VisitViews closet={closet} looks={looks} suggest={suggest} />
    </VisitFrame>
  );
}
