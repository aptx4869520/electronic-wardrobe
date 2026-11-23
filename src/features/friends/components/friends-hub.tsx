import Link from "next/link";
import { BackIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { FriendsPanel, SectionMore, type FriendsPanelProps } from "@/features/friends/components/friends-panel";
import { InviteLink } from "@/features/friends/components/invite-link";
import { GarmentImage } from "@/features/garments/components/garment-image";
import type { WishlistPiece } from "@/features/wishlist/server/wishlist";
import { getMessages } from "@/i18n/server";
import styles from "@/features/friends/components/friends-hub.module.css";

// How many saved pieces the hub shows; the whole list stays in Closet → Wishlist.
const SAVED_PREVIEW = 6;

// /friends (ADR 0046, hub layout 2026-10-24): what waits for an answer, your friends, pieces saved
// from them, what you sent, and adding a friend last.
export async function FriendsHub({ panel, wishlist }: {
  readonly panel: FriendsPanelProps | null;
  readonly wishlist: readonly WishlistPiece[];
}) {
  const t = (await getMessages()).people.friends;
  return (
    <div className={styles.hub}>
      <header className={styles.header}>
        <h1>{t.hub.title}</h1>
        <p>
          {t.hub.introBefore}
          <Link href="/profile?section=guide">{t.hub.guide}</Link>{t.hub.introAfter}
        </p>
      </header>
      {panel ? (
        <>
          <FriendsPanel {...panel} mode="hub" show={["waiting", "friends", "sent"]} saved={<SavedFromFriends pieces={wishlist} />} />
          <InviteLink inviteCode={panel.inviteCode} autoAccept={panel.autoAcceptByCode ?? false} />
        </>
      ) : (
        <p className={styles.muted}>{t.unavailable}</p>
      )}
    </div>
  );
}

const LISTS = {
  friends: { parts: ["friends"] },
  inbox: { parts: ["waiting", "sent"] },
} as const;

// /friends?list=…: one whole list on its own page, with the way back to Friends.
export async function FriendsList({ list, panel }: { readonly list: keyof typeof LISTS; readonly panel: FriendsPanelProps | null }) {
  const t = (await getMessages()).people.friends;
  return (
    <div className={styles.hub}>
      <header className={styles.listHeader}>
        <Link href="/friends" className={`${styles.back} ${reveal.reveal}`} aria-label={t.hub.backAria}>
          <BackIcon />
          <span className={`${reveal.label} ${reveal.labelAfter}`}>{t.hub.back}</span>
        </Link>
        <h1>{list === "friends" ? t.hub.listFriends : t.hub.listInbox}</h1>
      </header>
      {panel ? (
        <FriendsPanel {...panel} show={LISTS[list].parts} />
      ) : (
        <p className={styles.muted}>{t.unavailable}</p>
      )}
    </div>
  );
}

// A glance at the Wishlist (ADR 0045): the newest saved pieces, each opening as it does there.
async function SavedFromFriends({ pieces }: { readonly pieces: readonly WishlistPiece[] }) {
  const t = (await getMessages()).people.friends.hub;
  return (
    <section className={styles.saved} aria-labelledby="friends-saved">
      <div className={styles.savedHead}>
        <h2 id="friends-saved">
          {t.savedTitle} {pieces.length > 0 ? <span className={styles.count}>{pieces.length}</span> : null}
        </h2>
        {pieces.length > 0 ? <SectionMore href="/closet?view=wishlist" label={t.seeAll} /> : null}
      </div>
      {pieces.length === 0 ? (
        <p className={styles.muted}>{t.savedEmpty}</p>
      ) : (
        <ul className={styles.savedGrid}>
          {pieces.slice(0, SAVED_PREVIEW).map((piece) => (
            <li key={piece.id}>
              <Link href={`/piece/${encodeURIComponent(piece.id)}`} title={t.savedTitleAttr(piece.name, piece.ownerName)}>
                <span className={styles.savedMedia}>
                  <GarmentImage src={piece.imageUrl} alt={piece.name} fill sizes="(max-width: 620px) 30vw, 112px" />
                </span>
                <span className={styles.savedOwner}>{piece.ownerName}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
