"use client";

import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { getMessageInbox, type MessageInbox } from "@/features/messages/actions/messages";
import { useInboxRing } from "@/features/messages/client/inbox-ring";

// What waits in the member's messages (ADR 0095), kept once per tab for the header menu, the chat dock
// and the new-message pop-up. The header drives it: it is read on every page change, when the page comes
// back into view, when a conversation is read, and at once when the doorbell rings.

export const READ_EVENT = "messages:read";

let state: MessageInbox | null = null;
const subscribers = new Set<() => void>();
let loading = false;
let again = false;

export function reloadMessageInbox() {
  if (loading) { again = true; return; }
  loading = true;
  getMessageInbox().catch(() => null).then((next) => {
    if (next) { state = next; subscribers.forEach((notify) => notify()); }
    loading = false;
    if (again) { again = false; reloadMessageInbox(); }
  });
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  return () => { subscribers.delete(notify); };
}

// Reads the shared inbox without driving it.
export function useMessageInboxSnapshot(): MessageInbox | null {
  return useSyncExternalStore(subscribe, () => state, () => null);
}

// The one place that keeps the inbox fresh (the header's account menu).
export function useMessageInbox(enabled: boolean): MessageInbox | null {
  const pathname = usePathname();
  const snapshot = useMessageInboxSnapshot();
  useEffect(() => {
    if (!enabled) return;
    reloadMessageInbox();
    const onVisible = () => { if (document.visibilityState === "visible") reloadMessageInbox(); };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener(READ_EVENT, reloadMessageInbox);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener(READ_EVENT, reloadMessageInbox);
    };
  }, [enabled, pathname]);
  useInboxRing(reloadMessageInbox, enabled);
  return enabled ? snapshot : null;
}
