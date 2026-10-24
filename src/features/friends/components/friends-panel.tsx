"use client";

import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { LinkIcon, QrIcon, ResetIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { InviteQr } from "@/features/friends/components/invite-qr";
import { JoinByLink } from "@/features/friends/components/join-by-link";
import { GarmentImage } from "@/features/garments/components/garment-image";
import {
  acceptFriendRequest,
  blockUser,
  regenerateInviteCode,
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
  // Which parts to show; the profile places them in different sections (ADR 0031).
  readonly show?: readonly FriendsPanelPart[];
}

export type FriendsPanelPart = "invite" | "requests" | "suggestions" | "sent" | "friends" | "outgoing" | "blocked";
const ALL_PARTS: readonly FriendsPanelPart[] = ["invite", "requests", "suggestions", "sent", "friends", "outgoing", "blocked"];

// "Not saved" rather than "dismissed": the sender learns the answer without a rebuff.
const SENT_STATUS = { pending: "Waiting", accepted: "Saved", dismissed: "Not saved" } as const;

// Friends on the profile (ADR 0023, 0030): invite link, requests to answer, looks friends suggest,
// each friend with a switch for whether they may see my wardrobe, and blocks. The server
// re-renders the lists after each action.
export function FriendsPanel({ inviteCode, friends, incoming, outgoing, blocked, suggestions, sent = [], show = ALL_PARTS }: FriendsPanelProps) {
  const has = (part: FriendsPanelPart) => show.includes(part);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [code, setCode] = useState(inviteCode);
  const [showQr, setShowQr] = useState(false);
  // The link to show as a QR code; read only once the page is in the browser.
  const inviteUrl = showQr && typeof window !== "undefined" ? `${window.location.origin}/invite?code=${code}` : null;

  function act(action: () => Promise<FriendActionResult | SuggestionActionResult>, done: string) {
    startTransition(async () => {
      const result = await action();
      setMessage(result.ok ? done : "message" in result ? result.message : "That did not work. Refresh the page and try again.");
    });
  }

  const inviteLink = () => `${window.location.origin}/invite?code=${code}`;

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(inviteLink());
      setMessage("Invite link copied. Send it to a friend.");
    } catch {
      setMessage(`Copy this link: ${inviteLink()}`);
    }
  }

  function newInvite() {
    startTransition(async () => {
      const result = await regenerateInviteCode();
      if (!result.ok) {
        setMessage("A new link could not be made. Try again.");
        return;
      }
      setCode(result.code);
      setMessage("New invite link made. The old one no longer works.");
    });
  }

  function block(userId: string, name: string) {
    if (!window.confirm(`Block ${name}? You stop being friends, and neither of you can invite the other.`)) return;
    act(() => blockUser(userId), `${name} is blocked.`);
  }

  return (
    <section className={styles.panel} id="friends" aria-label="Friends">
      {has("invite") ? (
      <header className={styles.header}>
        <h2>Invite a friend</h2>
        <p className={styles.headerNote}>Send your link; you become friends when they accept.</p>
        <div className={styles.headerActions}>
          <button type="button" className={`${styles.primary} ${reveal.reveal}`} onClick={copyInvite} aria-label="Copy invite link">
            <span className={reveal.label}>Copy invite link</span>
            <LinkIcon />
          </button>
          <button
            type="button"
            className={reveal.reveal}
            onClick={() => setShowQr((value) => !value)}
            aria-expanded={showQr}
            aria-label="Show QR code"
          >
            <span className={reveal.label}>QR code</span>
            <QrIcon />
          </button>
          <button
            type="button"
            className={reveal.reveal}
            onClick={newInvite}
            disabled={pending}
            aria-label="New link (the old one stops working)"
          >
            <span className={reveal.label}>New link</span>
            <ResetIcon />
          </button>
        </div>
      </header>
      ) : null}
      {has("invite") ? (
        <>
          <AnimatePresence>
            {showQr && inviteUrl ? <InviteQr key={inviteUrl} link={inviteUrl} onClose={() => setShowQr(false)} /> : null}
          </AnimatePresence>
          <JoinByLink />
        </>
      ) : null}

      {has("requests") && incoming.length > 0 && (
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
                <button type="button" className={styles.quiet} disabled={pending} onClick={() => block(request.userId, request.name)}>
                  Block
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {has("suggestions") && suggestions.length === 0 ? (
        <p className={styles.empty}>No suggestions yet. Friends can compose looks from your pieces and send them here.</p>
      ) : null}

      {has("suggestions") && suggestions.length > 0 && (
        <div className={styles.group}>
          <h3>Looks friends suggested</h3>
          <ul>
            {suggestions.map((suggestion) => (
              <li key={suggestion.id} className={styles.suggestion}>
                <span className={styles.suggestionCopy}>
                  <strong>{suggestion.name}</strong>
                  <small>
                    from {suggestion.fromName}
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
        </div>
      )}

      {has("sent") && sent.length > 0 ? (
        <div className={styles.group}>
          <h3>Looks you sent</h3>
          <ul>
            {sent.map((look) => (
              <li key={look.id} className={styles.sent}>
                <span className={styles.suggestionCopy}>
                  <strong>{look.name}</strong>
                  <small>to {look.toName}</small>
                </span>
                <span className={styles.sentStatus} data-status={look.status}>{SENT_STATUS[look.status]}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {has("friends") ? (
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
                <button type="button" className={styles.quiet} disabled={pending} onClick={() => block(friend.userId, friend.name)}>
                  Block
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      ) : null}

      {has("outgoing") && outgoing.length > 0 && (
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

      {has("blocked") && blocked.length === 0 ? <p className={styles.empty}>You have not blocked anyone.</p> : null}

      {has("blocked") && blocked.length > 0 && (
        <div className={styles.group}>
          {/* Alone on its own page (Settings → Blocked people), the page's title names it. */}
          {show.length > 1 ? <h3>Blocked</h3> : null}
          <ul>
            {blocked.map((user) => (
              <li key={user.userId}>
                <span>{user.name}</span>
                <button type="button" disabled={pending} onClick={() => act(() => unblockUser(user.userId), `${user.name} is unblocked.`)}>
                  Unblock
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
