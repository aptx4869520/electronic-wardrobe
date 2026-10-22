import Link from "next/link";
import { FriendsPanel, type FriendsPanelProps } from "@/features/friends/components/friends-panel";
import styles from "@/features/friends/components/friends-hub.module.css";

// /friends (ADR 0046): everything to do with friends in one place, what waits for an answer first.
export function FriendsHub({ panel }: { readonly panel: FriendsPanelProps | null }) {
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
        <FriendsPanel {...panel} show={["requests", "suggestions", "friends", "invite", "outgoing", "sent"]} />
      ) : (
        <p className={styles.muted}>Friends are unavailable right now. Try again in a moment.</p>
      )}
    </div>
  );
}
