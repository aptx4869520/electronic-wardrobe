"use client";

import { useEffect, useRef } from "react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseBrowserAuthClient } from "@/lib/supabase-auth/browser";

// Listening for the doorbell (ADR 0095 item 3): one private channel "inbox:<Supabase user id>" per
// browser tab, shared by everything on the page that wants to hear it (the header menu, /messages).
// A ring says only "something new"; each listener then asks the server.

type Listener = () => void;
const listeners = new Set<Listener>();
let client: SupabaseClient | null = null;
let channel: RealtimeChannel | null = null;
let starting: Promise<void> | null = null;

async function start() {
  client ??= createSupabaseBrowserAuthClient();
  const { data } = await client.auth.getSession();
  const session = data.session;
  if (!session || listeners.size === 0) return;
  await client.realtime.setAuth(session.access_token);
  // Everyone stopped listening while the session was read.
  if (listeners.size === 0) { starting = null; return; }
  channel = client
    .channel(`inbox:${session.user.id}`, { config: { private: true } })
    .on("broadcast", { event: "ring" }, () => listeners.forEach((listener) => listener()))
    .subscribe();
}

function stop() {
  if (channel && client) void client.removeChannel(channel);
  channel = null;
  starting = null;
}

// Calls `onRing` whenever a message arrives for the signed-in member, while `enabled`.
export function useInboxRing(onRing: () => void, enabled = true) {
  const latest = useRef(onRing);
  useEffect(() => { latest.current = onRing; }, [onRing]);
  useEffect(() => {
    if (!enabled) return;
    const listener = () => latest.current();
    listeners.add(listener);
    if (!channel && !starting) starting = start().catch(() => { starting = null; });
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) stop();
    };
  }, [enabled]);
}
