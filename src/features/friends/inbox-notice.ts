import type { InboxItem, SocialInbox } from "@/features/friends/actions/friends";

// Which friend notification to announce (ADR 0093). The header asks for the inbox now and then; an
// item it has not announced before pops up once. What was announced is kept in this browser only
// (localStorage), so nothing new is stored on the server.

export const SEEN_STORAGE_KEY = "wardrobe:inbox-seen";

export interface InboxNotice {
  readonly item: InboxItem;
  // How many other new items came with it.
  readonly others: number;
}

export interface NoticeDecision {
  readonly notice: InboxNotice | null;
  // What to remember as announced: everything waiting now (answered items drop out by themselves).
  readonly seen: readonly string[];
}

// `seen` is null the first time this browser looks: what is already waiting is taken as known, so a
// member is not greeted by a pile of old notices. On the friends page the list itself shows them.
export function decideNotice(inbox: SocialInbox, seen: readonly string[] | null, onFriendsPage: boolean): NoticeDecision {
  const waiting = [...inbox.requests, ...inbox.suggestions];
  const ids = waiting.map((item) => item.id);
  if (seen === null || onFriendsPage) return { notice: null, seen: ids };
  const known = new Set(seen);
  const fresh = waiting.filter((item) => !known.has(item.id));
  // Requests come first, each list newest first, so the first fresh item is the one to show.
  return { notice: fresh.length > 0 ? { item: fresh[0], others: fresh.length - 1 } : null, seen: ids };
}

export function readSeen(): string[] | null {
  try {
    const raw = window.localStorage.getItem(SEEN_STORAGE_KEY);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : null;
  } catch {
    return null;
  }
}

export function writeSeen(ids: readonly string[]): void {
  try {
    window.localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Private windows or blocked storage: notices may repeat, nothing else breaks.
  }
}
