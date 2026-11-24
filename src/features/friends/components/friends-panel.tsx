"use client";

import Image from "next/image";
import Link from "next/link";
import { MessageIcon, MessageLink } from "@/features/messages/components/chat-dock";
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
import { useMessages } from "@/i18n/client";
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

// The sent look's status says "Not saved" rather than "dismissed": the sender learns the answer without a rebuff.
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
  const t = useMessages().people.friends.panel;
  const chat = useMessages().people.messages.message;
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
        text: result.ok ? done : "message" in result ? result.message : t.failed,
        tone: result.ok ? "done" : "error",
        id: Date.now(),
      });
    });
  }

  function block(userId: string, name: string) {
    if (!window.confirm(t.blockConfirm(name))) return;
    act(() => blockUser(userId), t.blocked(name));
  }

  // Requests and suggested looks in one list, requests first.
  const waitingRows: ReactNode[] = [
    ...incoming.map((request) => (
      <li key={`r-${request.friendshipId}`}>
        <FriendFace name={request.name} avatarUrl={request.avatarUrl} characterUrl={request.characterUrl} size="large" />
        <span className={styles.itemCopy}>
          <strong>{request.name}</strong>
          <small>{t.wantsToBeFriends}</small>
        </span>
        <span className={styles.rowActions}>
          <button
            type="button"
            className={styles.primary}
            disabled={pending}
            onClick={() => act(() => acceptFriendRequest(request.friendshipId), t.nowFriends(request.name))}
          >
            {t.accept}
          </button>
          <button type="button" disabled={pending} onClick={() => act(() => removeFriendship(request.friendshipId), t.declined)}>
            {t.decline}
          </button>
          <button type="button" className={`${styles.quiet} ${styles.danger}`} disabled={pending} onClick={() => block(request.userId, request.name)}>
            {t.block}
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
            {t.lookFrom(suggestion.fromName)}
            {suggestion.note ? t.lookNote(suggestion.note) : ""}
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
            onClick={() => act(() => respondToSuggestion({ id: suggestion.id, accept: true }), t.savedLook(suggestion.name))}
          >
            {t.saveToLooks}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => act(() => respondToSuggestion({ id: suggestion.id, accept: false }), t.dismissed)}
          >
            {t.dismiss}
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
          <small>{t.friendRequest}</small>
        </span>
        <span className={styles.sentStatus} data-status="pending">{t.waitingStatus}</span>
        <button
          type="button"
          className={styles.quiet}
          disabled={pending}
          onClick={() => act(() => removeFriendship(request.friendshipId), t.cancelled)}
        >
          {t.cancel}
        </button>
      </li>
    )),
    ...sent.map((look) => (
      <li key={`l-${look.id}`} className={styles.sent}>
        <span className={styles.itemCopy}>
          <strong>{look.name}</strong>
          <small>{t.lookFor(look.toName)}</small>
        </span>
        <span className={styles.sentStatus} data-status={look.status}>{t.status[look.status]}</span>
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
            title={t.waiting}
            count={waitingRows.length}
            more={hub && waitingRows.length > HUB_WAITING ? { href: INBOX_LIST_HREF, label: t.seeAll(waitingRows.length) } : null}
          />
          {waitingRows.length === 0 ? (
            <p className={styles.empty}>{t.nothingWaits}</p>
          ) : (
            <ul>{hub ? waitingRows.slice(0, HUB_WAITING) : waitingRows}</ul>
          )}
        </section>
      ) : null}

      {has("friends") && hub ? (
        <section className={styles.group} aria-labelledby="friends-list">
          <SectionHead
            id="friends-list"
            title={t.yourFriends}
            count={friends.length}
            more={friends.length > 0 ? { href: FRIENDS_LIST_HREF, label: friends.length > HUB_FRIENDS ? t.all(friends.length) : t.manage } : null}
          />
          {friends.length === 0 ? (
            <p className={styles.empty}>{t.noFriendsHub}</p>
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
          {show.length > 1 ? <SectionHead id="friends-list" title={t.yourFriends} count={friends.length} /> : null}
          {friends.length > 0 ? (
            <input
              type="search"
              className={styles.search}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t.searchPlaceholder(friends.length)}
              aria-label={t.searchAria}
            />
          ) : null}
          {friends.length === 0 ? (
            <p className={styles.empty}>{t.noFriends}</p>
          ) : shownFriends.length === 0 ? (
            <p className={styles.empty}>{t.noMatch(search.trim())}</p>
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
                        <small>{friend.theyShare ? t.shares : t.notShares}</small>
                      </span>
                    </span>
                    <span className={styles.rowActions}>
                      {friend.theyShare ? (
                        <span className={styles.friendLinks}>
                          <Link href={friendHref(friend.userId)}>{t.linkCloset}</Link>
                          <Link href={friendHref(friend.userId, "looks")}>{t.linkLooks}</Link>
                          <Link href={friendHref(friend.userId, "suggest")}>{t.linkSuggest}</Link>
                        </span>
                      ) : null}
                      <MessageLink person={{ id: friend.userId, name: friend.name, avatarUrl: friend.avatarUrl, characterUrl: null }} className={styles.chatLink} label={chat}>
                        <MessageIcon size={18} />
                      </MessageLink>
                      <button
                        type="button"
                        className={`${styles.manageToggle} ${reveal.reveal}`}
                        aria-expanded={open}
                        aria-label={open ? t.doneAria(friend.name) : t.manageAria(friend.name)}
                        onClick={() => setManaging(open ? null : friend.friendshipId)}
                      >
                        <span className={reveal.label}>{open ? t.done : t.manage}</span>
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
                                shares ? t.canSeeNow(friend.name) : t.canSeeNot(friend.name),
                              );
                            }}
                          />
                          {t.canSee}
                        </label>
                        <span className={styles.rowActions}>
                          <button
                            type="button"
                            className={`${styles.quiet} ${styles.danger}`}
                            disabled={pending}
                            onClick={() => {
                              if (!window.confirm(t.removeConfirm(friend.name))) return;
                              act(() => removeFriendship(friend.friendshipId), t.removed(friend.name));
                            }}
                          >
                            {t.remove}
                          </button>
                          <button type="button" className={`${styles.quiet} ${styles.danger}`} disabled={pending} onClick={() => block(friend.userId, friend.name)}>
                            {t.block}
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
            title={t.youSent}
            count={hub ? undefined : sentRows.length}
            more={hub && sentRows.length > HUB_SENT ? { href: INBOX_LIST_HREF, label: t.seeAll(sentRows.length) } : null}
          />
          {sentRows.length === 0 ? (
            <p className={styles.empty}>{t.nothingSent}</p>
          ) : (
            <ul>{hub ? sentRows.slice(0, HUB_SENT) : sentRows}</ul>
          )}
        </section>
      ) : null}

      {has("blocked") && blocked.length === 0 ? <p className={styles.empty}>{t.noBlocks}</p> : null}

      {has("blocked") && blocked.length > 0 && (
        <section className={styles.group}>
          {/* Alone on its own page (Settings → Blocked people), the page's title names it. */}
          {show.length > 1 ? <h2>{t.blockedTitle}</h2> : null}
          <ul>
            {blocked.map((user) => (
              <li key={user.userId}>
                <span className={styles.itemCopy}><strong>{user.name}</strong></span>
                <button type="button" disabled={pending} onClick={() => act(() => unblockUser(user.userId), t.unblocked(user.name))}>
                  {t.unblock}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
