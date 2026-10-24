import Link from "next/link";
import { BackIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { FriendsPanel, SectionMore, type FriendsPanelProps } from "@/features/friends/components/friends-panel";
import { InviteLink } from "@/features/friends/components/invite-link";
import { GarmentImage } from "@/features/garments/components/garment-image";
import type { WishlistPiece } from "@/features/wishlist/server/wishlist";
import styles from "@/features/friends/components/friends-hub.module.css";

// How many saved pieces the hub shows; the whole list stays in Closet → Wishlist.
const SAVED_PREVIEW = 6;

// /friends (ADR 0046, hub layout 2026-10-24): what waits for an answer, your friends, pieces saved
// from them, what you sent, and adding a friend last.
export function FriendsHub({ panel, wishlist }: {
  readonly panel: FriendsPanelProps | null;
  readonly wishlist: readonly WishlistPiece[];
}) {
  return (
    <div className={styles.hub}>
      <header className={styles.header}>
        <h1>Friends</h1>
        <p>
          Friends see your pieces and looks, never what you hide. How it works:{" "}
          <Link href="/profile?section=guide">Guide</Link>.
        </p>
      </header>
      {panel ? (
        <>
          <FriendsPanel {...panel} mode="hub" show={["waiting", "friends", "sent"]} saved={<SavedFromFriends pieces={wishlist} />} />
          <InviteLink inviteCode={panel.inviteCode} autoAccept={panel.autoAcceptByCode ?? false} />
        </>
      ) : (
        <p className={styles.muted}>Friends are unavailable right now. Try again in a moment.</p>
      )}
    </div>
  );
}

const LISTS = {
  friends: { title: "Your friends", parts: ["friends"] },
  inbox: { title: "Requests and looks", parts: ["waiting", "sent"] },
} as const;

// /friends?list=…: one whole list on its own page, with the way back to Friends.
export function FriendsList({ list, panel }: { readonly list: keyof typeof LISTS; readonly panel: FriendsPanelProps | null }) {
  return (
    <div className={styles.hub}>
      <header className={styles.listHeader}>
        <Link href="/friends" className={`${styles.back} ${reveal.reveal}`} aria-label="Back to Friends">
          <BackIcon />
          <span className={`${reveal.label} ${reveal.labelAfter}`}>Friends</span>
        </Link>
        <h1>{LISTS[list].title}</h1>
      </header>
      {panel ? (
        <FriendsPanel {...panel} show={LISTS[list].parts} />
      ) : (
        <p className={styles.muted}>Friends are unavailable right now. Try again in a moment.</p>
      )}
    </div>
  );
}

// A glance at the Wishlist (ADR 0045): the newest saved pieces, each opening as it does there.
function SavedFromFriends({ pieces }: { readonly pieces: readonly WishlistPiece[] }) {
  return (
    <section className={styles.saved} aria-labelledby="friends-saved">
      <div className={styles.savedHead}>
        <h2 id="friends-saved">
          Saved from friends {pieces.length > 0 ? <span className={styles.count}>{pieces.length}</span> : null}
        </h2>
        {pieces.length > 0 ? <SectionMore href="/closet?view=wishlist" label="See all" /> : null}
      </div>
      {pieces.length === 0 ? (
        <p className={styles.muted}>Press Save on a piece in a friend&rsquo;s closet and it shows up here.</p>
      ) : (
        <ul className={styles.savedGrid}>
          {pieces.slice(0, SAVED_PREVIEW).map((piece) => (
            <li key={piece.id}>
              <Link href={`/piece/${encodeURIComponent(piece.id)}`} title={`${piece.name}, from ${piece.ownerName}`}>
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
