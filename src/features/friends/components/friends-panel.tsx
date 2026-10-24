"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { GarmentImage } from "@/features/garments/components/garment-image";
import {
  acceptFriendRequest,
  blockUser,
  removeFriendship,
  respondToSuggestion,
  setFriendSharing,
  unblockUser,
  type FriendActionResult,
  type SuggestionActionResult,
} from "@/features/friends/actions/friends";
import styles from "@/features/friends/components/friends-panel.module.css";

export interface FriendsPanelProps {
  readonly inviteCode: string;
  readonly friends: readonly {
    readonly friendshipId: string;
    readonly userId: string;
    readonly name: string;
    readonly avatarUrl: string | null;
    readonly iShare: boolean;
    readonly theyShare: boolean;
  }[];
  readonly incoming: readonly { readonly friendshipId: string; readonly userId: string; readonly name: string }[];
  readonly outgoing: readonly { readonly friendshipId: string; readonly name: string }[];
  readonly blocked: readonly { readonly userId: string; readonly name: string }[];
  // Looks friends made from the member's pieces and sent them (ADR 0030).
  readonly suggestions: readonly {
    readonly id: string;
    readonly fromName: string;
    readonly name: string;
    readonly note: string | null;
    readonly pieces: readonly { readonly id: string; readonly name: string; readonly imageUrl: string }[];
  }[];
  // Looks the member sent to friends, and what became of them (ADR 0030 addendum).
  readonly sent?: readonly {
    readonly id: string;
    readonly toName: string;
    readonly name: string;
    readonly status: "pending" | "accepted" | "dismissed";
  }[];
  // Which parts to show; Settings shows only the blocked list (ADR 0046).
  readonly show?: readonly FriendsPanelPart[];
  // Friends' pieces the member saved, placed after the friends (built on the server).
  readonly saved?: ReactNode;
}

export type FriendsPanelPart = "waiting" | "friends" | "sent" | "blocked";
const ALL_PARTS: readonly FriendsPanelPart[] = ["waiting", "friends", "sent", "blocked"];

// "Not saved" rather than "dismissed": the sender learns the answer without a rebuff.
const SENT_STATUS = { pending: "Waiting", accepted: "Saved", dismissed: "Not saved" } as const;

// Friends (ADR 0023, 0030; laid out as a hub on 2026-10-24, ADR 0046 addendum): what waits for an
// answer first, then each friend as a card with their wardrobe and a switch for whether they may see
// mine, saved pieces, what I sent, and blocks. The server re-renders the lists after each action.
export function FriendsPanel({ friends, incoming, outgoing, blocked, suggestions, sent = [], show = ALL_PARTS, saved }: FriendsPanelProps) {
  const has = (part: FriendsPanelPart) => show.includes(part);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const waiting = incoming.length + suggestions.length;

  function act(action: () => Promise<FriendActionResult | SuggestionActionResult>, done: string) {
    startTransition(async () => {
      const result = await action();
      setMessage(result.ok ? done : "message" in result ? result.message : "That did not work. Refresh the page and try again.");
    });
  }

  function block(userId: string, name: string) {
    if (!window.confirm(`Block ${name}? You stop being friends, and neither of you can invite the other.`)) return;
    act(() => blockUser(userId), `${name} is blocked.`);
  }

  const friendHref = (userId: string, view?: "looks" | "suggest") =>
    `/friends?user=${encodeURIComponent(userId)}${view ? `&view=${view}` : ""}`;

  return (
    <div className={styles.panel}>
      {has("waiting") && waiting > 0 ? (
        <section className={styles.group} aria-labelledby="friends-waiting">
          <h2 id="friends-waiting">Waiting for you <span className={styles.count}>{waiting}</span></h2>
          <ul>
            {incoming.map((request) => (
              <li key={request.friendshipId}>
                <span className={styles.itemCopy}>
                  <strong>{request.name}</strong>
                  <small>wants to be friends</small>
                </span>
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
                <button type="button" className={styles.quiet} disabled={pending} onClick={() => block(request.userId, request.name)}>
                  Block
                </button>
              </li>
            ))}
            {suggestions.map((suggestion) => (
              <li key={suggestion.id}>
                <span className={styles.itemCopy}>
                  <strong>{suggestion.name}</strong>
                  <small>
                    a look from {suggestion.fromName}
                    {suggestion.note ? ` · “${suggestion.note}”` : ""}
                  </small>
                </span>
                <span className={styles.suggestionPieces}>
                  {suggestion.pieces.map((piece) => (
                    <span className={styles.suggestionPiece} key={piece.id} title={piece.name}>
                      <GarmentImage src={piece.imageUrl} alt={piece.name} fill sizes="44px" />
                    </span>
                  ))}
                </span>
                <button
                  type="button"
                  className={styles.primary}
                  disabled={pending || suggestion.pieces.length === 0}
                  onClick={() => act(
                    () => respondToSuggestion({ id: suggestion.id, accept: true }),
                    `Saved “${suggestion.name}” to your looks.`,
                  )}
                >
                  Save to my looks
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => act(() => respondToSuggestion({ id: suggestion.id, accept: false }), "Suggestion dismissed.")}
                >
                  Dismiss
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {has("friends") ? (
        <section className={styles.group} aria-labelledby="friends-list">
          <h2 id="friends-list">Your friends {friends.length > 0 ? <span className={styles.count}>{friends.length}</span> : null}</h2>
          {friends.length === 0 ? (
            <p className={styles.empty}>No friends yet. Send your invite link below to someone.</p>
          ) : (
            <ul className={styles.friendCards}>
              {friends.map((friend) => (
                <li key={friend.friendshipId} className={styles.friendCard}>
                  <span className={styles.friendHead}>
                    {friend.avatarUrl ? (
                      <Image src={friend.avatarUrl} alt="" width={40} height={40} className={styles.avatar} unoptimized />
                    ) : (
                      <span className={styles.avatar} aria-hidden="true">{friend.name.slice(0, 1).toUpperCase()}</span>
                    )}
                    <span className={styles.itemCopy}>
                      <strong>{friend.name}</strong>
                      <small>{friend.theyShare ? "Shares their wardrobe with you" : "Not sharing their wardrobe"}</small>
                    </span>
                  </span>
                  {friend.theyShare ? (
                    <span className={styles.friendLinks}>
                      <Link href={friendHref(friend.userId)}>Closet</Link>
                      <Link href={friendHref(friend.userId, "looks")}>Looks</Link>
                      <Link href={friendHref(friend.userId, "suggest")}>Suggest a look</Link>
                    </span>
                  ) : null}
                  <span className={styles.friendFoot}>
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
                    <span className={styles.friendManage}>
                      <button
                        type="button"
                        className={styles.quiet}
                        disabled={pending}
                        onClick={() => {
                          if (!window.confirm(`Remove ${friend.name} as a friend?`)) return;
                          act(() => removeFriendship(friend.friendshipId), `${friend.name} is no longer a friend.`);
                        }}
                      >
                        Remove
                      </button>
                      <button type="button" className={styles.quiet} disabled={pending} onClick={() => block(friend.userId, friend.name)}>
                        Block
                      </button>
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {has("friends") ? <p className={styles.message} aria-live="polite">{message}</p> : null}

      {saved}

      {has("sent") && (sent.length > 0 || outgoing.length > 0) ? (
        <section className={styles.group} aria-labelledby="friends-sent">
          <h2 id="friends-sent">You sent</h2>
          <ul>
            {outgoing.map((request) => (
              <li key={request.friendshipId} className={styles.sent}>
                <span className={styles.itemCopy}>
                  <strong>{request.name}</strong>
                  <small>friend request</small>
                </span>
                <span className={styles.sentStatus} data-status="pending">Waiting</span>
                <button
                  type="button"
                  className={styles.quiet}
                  disabled={pending}
                  onClick={() => act(() => removeFriendship(request.friendshipId), "Request cancelled.")}
                >
                  Cancel
                </button>
              </li>
            ))}
            {sent.map((look) => (
              <li key={look.id} className={styles.sent}>
                <span className={styles.itemCopy}>
                  <strong>{look.name}</strong>
                  <small>a look for {look.toName}</small>
                </span>
                <span className={styles.sentStatus} data-status={look.status}>{SENT_STATUS[look.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {has("blocked") && blocked.length === 0 ? <p className={styles.empty}>You have not blocked anyone.</p> : null}

      {has("blocked") && blocked.length > 0 && (
        <section className={styles.group}>
          {/* Alone on its own page (Settings → Blocked people), the page's title names it. */}
          {show.length > 1 ? <h2>Blocked</h2> : null}
          <ul>
            {blocked.map((user) => (
              <li key={user.userId}>
                <span className={styles.itemCopy}><strong>{user.name}</strong></span>
                <button type="button" disabled={pending} onClick={() => act(() => unblockUser(user.userId), `${user.name} is unblocked.`)}>
                  Unblock
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {has("friends") ? null : <p className={styles.message} aria-live="polite">{message}</p>}
    </div>
  );
}
