"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useState, useTransition, type ReactNode } from "react";
import { Toast, type ToastMessage } from "@/components/toast/toast";
import { useReportBusy } from "@/components/page-loading/busy";
import { CheckIcon, ForwardIcon, MoreIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { GarmentImage } from "@/features/garments/components/garment-image";
import { FriendFace } from "@/features/friends/components/friend-face";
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
  // Anyone who types the code becomes a friend without being asked (Settings → Privacy).
  readonly autoAcceptByCode?: boolean;
  readonly friends: readonly {
    readonly friendshipId: string;
    readonly userId: string;
    readonly name: string;
    readonly avatarUrl: string | null;
    readonly iShare: boolean;
    readonly theyShare: boolean;
  }[];
  // Who asked, with their picture and pixel character for the row (ADR 0093).
  readonly incoming: readonly {
    readonly friendshipId: string;
    readonly userId: string;
    readonly name: string;
    readonly avatarUrl: string | null;
    readonly characterUrl: string | null;
  }[];
  readonly outgoing: readonly { readonly friendshipId: string; readonly name: string }[];
  readonly blocked: readonly { readonly userId: string; readonly name: string }[];
  // Looks friends made from the member's pieces and sent them (ADR 0030).
  readonly suggestions: readonly {
    readonly id: string;
    readonly fromName: string;
    readonly fromAvatarUrl: string | null;
    readonly fromCharacterUrl: string | null;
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
  // "hub": a few of each with a way to the whole list, so /friends keeps its size however many
  // friends there are; "full": the whole lists, on their own pages (owner, 2026-10-24).
  readonly mode?: "hub" | "full";
  // Friends' pieces the member saved, placed after the friends (built on the server).
  readonly saved?: ReactNode;
}

export type FriendsPanelPart = "waiting" | "friends" | "sent" | "blocked";
const ALL_PARTS: readonly FriendsPanelPart[] = ["waiting", "friends", "sent", "blocked"];

// How much of each list the hub shows before "See all".
const HUB_WAITING = 3;
const HUB_FRIENDS = 8;
const HUB_SENT = 3;
export const FRIENDS_LIST_HREF = "/friends?list=friends";
export const INBOX_LIST_HREF = "/friends?list=inbox";

// "Not saved" rather than "dismissed": the sender learns the answer without a rebuff.
const SENT_STATUS = { pending: "Waiting", accepted: "Saved", dismissed: "Not saved" } as const;

const friendHref = (userId: string, view?: "looks" | "suggest") =>
  `/friends?user=${encodeURIComponent(userId)}${view ? `&view=${view}` : ""}`;

type Friend = FriendsPanelProps["friends"][number];

function Avatar({ friend, size }: { readonly friend: Pick<Friend, "name" | "avatarUrl">; readonly size: number }) {
  return friend.avatarUrl ? (
    <Image src={friend.avatarUrl} alt="" width={size} height={size} className={styles.avatar} style={{ width: size, height: size }} unoptimized />
  ) : (
    <span className={styles.avatar} style={{ width: size, height: size }} aria-hidden="true">{friend.name.slice(0, 1).toUpperCase()}</span>
  );
}

// "See all" and "Manage" beside a section's title (owner, 2026-10-24): a round arrow whose words open
// on hover, like the site's other icon buttons.
export function SectionMore({ href, label }: { readonly href: string; readonly label: string }) {
  return (
    <Link href={href} className={`${styles.more} ${reveal.reveal}`} aria-label={label}>
      <span className={reveal.label}>{label}</span>
      <ForwardIcon />
    </Link>
  );
}

function SectionHead({ id, title, count, more }: {
  readonly id: string;
  readonly title: string;
  readonly count?: number;
  readonly more?: { readonly href: string; readonly label: string } | null;
}) {
  return (
    <div className={styles.sectionHead}>
      <h2 id={id}>
        {title} {count ? <span className={styles.count}>{count}</span> : null}
      </h2>
      {more ? <SectionMore href={more.href} label={more.label} /> : null}
    </div>
  );
}

// Friends (ADR 0023, 0030; laid out for many friends on 2026-10-24, ADR 0046 addendum): what waits
// for an answer, friends, saved pieces, what I sent, and blocks. The server re-renders after each action.
export function FriendsPanel({
  friends, incoming, outgoing, blocked, suggestions, sent = [], show = ALL_PARTS, mode = "full", saved,
}: FriendsPanelProps) {
  const has = (part: FriendsPanelPart) => show.includes(part);
  const hub = mode === "hub";
  const [pending, startTransition] = useTransition();
  useReportBusy(pending);
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const clearMessage = useCallback(() => setMessage(null), []);
  const [search, setSearch] = useState("");
  const [managing, setManaging] = useState<string | null>(null);

  function act(action: () => Promise<FriendActionResult | SuggestionActionResult>, done: string) {
    startTransition(async () => {
      const result = await action();
      setMessage({
        text: result.ok ? done : "message" in result ? result.message : "That did not work. Refresh the page and try again.",
        tone: result.ok ? "done" : "error",
        id: Date.now(),
      });
    });
  }

  function block(userId: string, name: string) {
    if (!window.confirm(`Block ${name}? You stop being friends, and neither of you can invite the other.`)) return;
    act(() => blockUser(userId), `${name} is blocked.`);
  }

  // Requests and suggested looks in one list, requests first.
  const waitingRows: ReactNode[] = [
    ...incoming.map((request) => (
      <li key={`r-${request.friendshipId}`}>
        <FriendFace name={request.name} avatarUrl={request.avatarUrl} characterUrl={request.characterUrl} size="large" />
        <span className={styles.itemCopy}>
          <strong>{request.name}</strong>
          <small>wants to be friends</small>
        </span>
        <span className={styles.rowActions}>
          <button
            type="button"
            className={styles.primary}
            disabled={pending}
            onClick={() => act(() => acceptFriendRequest(request.friendshipId), `You and ${request.name} are now friends.`)}
          >
            Accept
          </button>
          <button type="button" disabled={pending} onClick={() => act(() => removeFriendship(request.friendshipId), "Request declined.")}>
            Decline
          </button>
          <button type="button" className={`${styles.quiet} ${styles.danger}`} disabled={pending} onClick={() => block(request.userId, request.name)}>
            Block
          </button>
        </span>
      </li>
    )),
    ...suggestions.map((suggestion) => (
      <li key={`s-${suggestion.id}`}>
        <FriendFace name={suggestion.fromName} avatarUrl={suggestion.fromAvatarUrl} characterUrl={suggestion.fromCharacterUrl} size="large" />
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
        <span className={styles.rowActions}>
          <button
            type="button"
            className={styles.primary}
            disabled={pending || suggestion.pieces.length === 0}
            onClick={() => act(() => respondToSuggestion({ id: suggestion.id, accept: true }), `Saved “${suggestion.name}” to your looks.`)}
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
        </span>
      </li>
    )),
  ];

  const sentRows: ReactNode[] = [
    ...outgoing.map((request) => (
      <li key={`o-${request.friendshipId}`} className={styles.sent}>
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
    )),
    ...sent.map((look) => (
      <li key={`l-${look.id}`} className={styles.sent}>
        <span className={styles.itemCopy}>
          <strong>{look.name}</strong>
          <small>a look for {look.toName}</small>
        </span>
        <span className={styles.sentStatus} data-status={look.status}>{SENT_STATUS[look.status]}</span>
      </li>
    )),
  ];

  const query = search.trim().toLowerCase();
  const shownFriends = query ? friends.filter((friend) => friend.name.toLowerCase().includes(query)) : friends;

  return (
    <div className={styles.panel} data-mode={mode}>
      {has("waiting") && (waitingRows.length > 0 || !hub) ? (
        <section className={styles.group} aria-labelledby="friends-waiting">
          <SectionHead
            id="friends-waiting"
            title="Waiting for you"
            count={waitingRows.length}
            more={hub && waitingRows.length > HUB_WAITING ? { href: INBOX_LIST_HREF, label: `See all ${waitingRows.length}` } : null}
          />
          {waitingRows.length === 0 ? (
            <p className={styles.empty}>Nothing waits for an answer.</p>
          ) : (
            <ul>{hub ? waitingRows.slice(0, HUB_WAITING) : waitingRows}</ul>
          )}
        </section>
      ) : null}

      {has("friends") && hub ? (
        <section className={styles.group} aria-labelledby="friends-list">
          <SectionHead
            id="friends-list"
            title="Your friends"
            count={friends.length}
            more={friends.length > 0 ? { href: FRIENDS_LIST_HREF, label: friends.length > HUB_FRIENDS ? `All ${friends.length}` : "Manage" } : null}
          />
          {friends.length === 0 ? (
            <p className={styles.empty}>No friends yet. Share your friend code below.</p>
          ) : (
            <ul className={styles.chips}>
              {friends.slice(0, HUB_FRIENDS).map((friend) => (
                <li key={friend.friendshipId}>
                  <Link href={friend.theyShare ? friendHref(friend.userId) : FRIENDS_LIST_HREF} className={styles.chip}>
                    <Avatar friend={friend} size={52} />
                    <span className={styles.chipName}>{friend.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {has("friends") && !hub ? (
        <section className={styles.group} aria-labelledby="friends-list">
          {/* Alone on its own page (/friends?list=friends), the page's title names it. */}
          {show.length > 1 ? <SectionHead id="friends-list" title="Your friends" count={friends.length} /> : null}
          {friends.length > 0 ? (
            <input
              type="search"
              className={styles.search}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={`Search ${friends.length} ${friends.length === 1 ? "friend" : "friends"}`}
              aria-label="Search friends"
            />
          ) : null}
          {friends.length === 0 ? (
            <p className={styles.empty}>No friends yet. Share your friend code on the Friends page.</p>
          ) : shownFriends.length === 0 ? (
            <p className={styles.empty}>No friend called &ldquo;{search.trim()}&rdquo;.</p>
          ) : (
            <ul>
              {shownFriends.map((friend) => {
                const open = managing === friend.friendshipId;
                return (
                  <li key={friend.friendshipId} className={styles.friendRow}>
                    <span className={styles.friendHead}>
                      <Avatar friend={friend} size={36} />
                      <span className={styles.itemCopy}>
                        <strong>{friend.name}</strong>
                        <small>{friend.theyShare ? "Shares their wardrobe" : "Not sharing their wardrobe"}</small>
                      </span>
                    </span>
                    <span className={styles.rowActions}>
                      {friend.theyShare ? (
                        <span className={styles.friendLinks}>
                          <Link href={friendHref(friend.userId)}>Closet</Link>
                          <Link href={friendHref(friend.userId, "looks")}>Looks</Link>
                          <Link href={friendHref(friend.userId, "suggest")}>Suggest</Link>
                        </span>
                      ) : null}
                      <button
                        type="button"
                        className={`${styles.manageToggle} ${reveal.reveal}`}
                        aria-expanded={open}
                        aria-label={open ? `Done managing ${friend.name}` : `Manage ${friend.name}`}
                        onClick={() => setManaging(open ? null : friend.friendshipId)}
                      >
                        <span className={reveal.label}>{open ? "Done" : "Manage"}</span>
                        {open ? <CheckIcon /> : <MoreIcon />}
                      </button>
                    </span>
                    {open ? (
                      <span className={styles.manage}>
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
                        <span className={styles.rowActions}>
                          <button
                            type="button"
                            className={`${styles.quiet} ${styles.danger}`}
                            disabled={pending}
                            onClick={() => {
                              if (!window.confirm(`Remove ${friend.name} as a friend?`)) return;
                              act(() => removeFriendship(friend.friendshipId), `${friend.name} is no longer a friend.`);
                            }}
                          >
                            Remove
                          </button>
                          <button type="button" className={`${styles.quiet} ${styles.danger}`} disabled={pending} onClick={() => block(friend.userId, friend.name)}>
                            Block
                          </button>
                        </span>
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      <Toast message={message} onDone={clearMessage} />

      {saved}

      {has("sent") && (sentRows.length > 0 || !hub) ? (
        <section className={styles.group} aria-labelledby="friends-sent">
          <SectionHead
            id="friends-sent"
            title="You sent"
            count={hub ? undefined : sentRows.length}
            more={hub && sentRows.length > HUB_SENT ? { href: INBOX_LIST_HREF, label: `See all ${sentRows.length}` } : null}
          />
          {sentRows.length === 0 ? (
            <p className={styles.empty}>Nothing sent yet.</p>
          ) : (
            <ul>{hub ? sentRows.slice(0, HUB_SENT) : sentRows}</ul>
          )}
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
    </div>
  );
}
