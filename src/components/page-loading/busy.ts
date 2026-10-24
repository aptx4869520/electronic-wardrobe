"use client";

import { useEffect, useSyncExternalStore } from "react";

// Work the page is waiting on that no link press announces (owner, 2026-10-24): a navigation started in
// code (router.push) or a server action. Each source reports React's own pending flag, so the top bar
// ends exactly when the work does, rather than when the address happens to change.
let busy = 0;
// Which stretch of busyness this is: a new number each time the page goes from idle to busy, 0 when idle.
let stretch = 0;
let stretches = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function change(by: 1 | -1) {
  const wasBusy = busy > 0;
  busy = Math.max(0, busy + by);
  if (!wasBusy && busy > 0) {
    stretches += 1;
    stretch = stretches;
  } else if (busy === 0) {
    stretch = 0;
  }
  for (const listener of listeners) listener();
}

// Counts this component as busy while `pending` is true.
export function useReportBusy(pending: boolean) {
  useEffect(() => {
    if (!pending) return;
    change(1);
    return () => change(-1);
  }, [pending]);
}

// The current stretch of busyness (see above), or 0 when nothing is under way.
export function useBusyStretch(): number {
  return useSyncExternalStore(subscribe, () => stretch, () => 0);
}
