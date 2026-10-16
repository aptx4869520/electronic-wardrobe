"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import {
  acceptFriendRequest,
  removeFriendship,
  setFriendSharing,
  type FriendActionResult,
} from "@/features/friends/actions/friends";
import styles from "@/features/friends/components/friends-panel.module.css";

export interface FriendsPanelProps {
  readonly inviteCode: string;
  readonly friends: readonly {
    readonly friendshipId: string;
    readonly userId: string;
    readonly name: string;
    readonly iShare: boolean;
    readonly theyShare: boolean;
  }[];
  readonly incoming: readonly { readonly friendshipId: string; readonly name: string }[];
  readonly outgoing: readonly { readonly friendshipId: string; readonly name: string }[];
}

// Friends on the profile (ADR 0023): invite link, requests to answer, and each friend with a
// switch for whether they may see my wardrobe. The server re-renders the lists after each action.
export function FriendsPanel({ inviteCode, friends, incoming, outgoing }: FriendsPanelProps) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  function act(action: () => Promise<FriendActionResult>, done: string) {
    startTransition(async () => {
      const result = await action();
      setMessage(result.ok ? done : "That did not work. Refresh the page and try again.");
    });
  }

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/invite?code=${inviteCode}`);
      setMessage("Invite link copied. Send it to a friend.");
    } catch {
      setMessage(`Copy this link: ${window.location.origin}/invite?code=${inviteCode}`);
    }
  }

  return (
    <section className={styles.panel} id="friends" aria-labelledby="friends-title">
      <header className={styles.header}>
        <p>Friends</p>
        <h2 id="friends-title">People who can see your wardrobe.</h2>
        <button type="button" className={styles.primary} onClick={copyInvite}>
          Copy invite link
        </button>
      </header>

      {incoming.length > 0 && (
        <div className={styles.group}>
          <h3>Asked to be your friend</h3>
          <ul>
            {incoming.map((request) => (
              <li key={request.friendshipId}>
                <span>{request.name}</span>
                <button
                  type="button"
                  className={styles.primary}
                  disabled={pending}
                  onClick={() => act(() => acceptFriendRequest(request.friendshipId), `You and ${request.name} are now friends.`)}
                >
                  Accept
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => act(() => removeFriendship(request.friendshipId), "Request declined.")}
                >
                  Decline
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={styles.group}>
        <h3>Friends</h3>
        {friends.length === 0 ? (
          <p className={styles.empty}>No friends yet. Copy your invite link and send it to someone.</p>
        ) : (
          <ul>
            {friends.map((friend) => (
              <li key={friend.friendshipId}>
                <span>
                  {friend.theyShare ? <Link href={`/friends?user=${encodeURIComponent(friend.userId)}`}>{friend.name}</Link> : friend.name}
                </span>
                <label className={styles.share}>
                  <input
                    type="checkbox"
                    checked={friend.iShare}
                    disabled={pending}
                    onChange={(event) => {
                      const shares = event.target.checked;
                      act(
                        () => setFriendSharing(friend.friendshipId, shares),
                        shares ? `${friend.name} can see your wardrobe.` : `${friend.name} can no longer see your wardrobe.`,
                      );
                    }}
                  />
                  Can see my wardrobe
                </label>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => act(() => removeFriendship(friend.friendshipId), `${friend.name} is no longer a friend.`)}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {outgoing.length > 0 && (
        <div className={styles.group}>
          <h3>Waiting for an answer</h3>
          <ul>
            {outgoing.map((request) => (
              <li key={request.friendshipId}>
                <span>{request.name}</span>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => act(() => removeFriendship(request.friendshipId), "Request cancelled.")}
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className={styles.message} aria-live="polite">{message}</p>
    </section>
  );
}
