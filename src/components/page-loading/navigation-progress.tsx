"use client";

import { useEffect, useState } from "react";
import { useBusyStretch } from "@/components/page-loading/busy";
import styles from "@/components/page-loading/page-loading.module.css";

// Waits this long before showing the bar, so a page that arrives at once never flashes it.
const SHOW_AFTER_MS = 120;
const GIVE_UP_MS = 12_000;

const here = () => `${window.location.pathname}${window.location.search}`;
const NAVIGATED = "ew:navigated";

// The router writes the address with pushState or replaceState when a navigation lands, even one
// that ends where it began (a redirect back); those calls are announced so the bar can finish. The
// announcement waits for a microtask: Next writes the address from inside a useInsertionEffect, where
// React allows no state updates, and the bar's listener updates state.
function announceHistoryWrites() {
  const marked = history as History & { ewAnnounced?: boolean };
  if (marked.ewAnnounced) return;
  marked.ewAnnounced = true;
  for (const name of ["pushState", "replaceState"] as const) {
    const original = history[name].bind(history);
    history[name] = (...args: Parameters<History["pushState"]>) => {
      original(...args);
      queueMicrotask(() => window.dispatchEvent(new Event(NAVIGATED)));
    };
  }
}

// A bar along the top from a press on a link inside the site until the browser has moved on from
// where it was (owner, 2026-10-24). It compares the whole address, query included, since many links
// here only change the query (?section=, ?look=), and it does not wait for the link's own address:
// a page may redirect elsewhere (/model goes on to /model?look=…). Waiting for either left it up.
export function NavigationProgress() {
  // The address the press left from; the wait ends once the browser is anywhere else.
  const [target, setTarget] = useState<string | null>(null);
  // The wait that has gone on long enough to show the bar.
  const [shownFor, setShownFor] = useState<string | null>(null);
  // Work reported by the page itself (useReportBusy), shown after the same short wait.
  const busy = useBusyStretch();
  const [busyShownFor, setBusyShownFor] = useState(0);

  useEffect(() => {
    if (!busy) return;
    const shown = window.setTimeout(() => setBusyShownFor(busy), SHOW_AFTER_MS);
    return () => window.clearTimeout(shown);
  }, [busy]);

  useEffect(() => {
    // In the capture phase: next/link cancels the click to navigate in the page, which a listener
    // further along would take for a press that went nowhere.
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest("a");
      if (!link || link.target || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (`${url.pathname}${url.search}` === here()) return;
      setTarget(here());
    }
    announceHistoryWrites();
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // Done when the browser has left the address (checked on each frame), or given up after a while.
  useEffect(() => {
    if (!target) return;
    const shown = window.setTimeout(() => setShownFor(target), SHOW_AFTER_MS);
    const giveUp = window.setTimeout(() => setTarget(null), GIVE_UP_MS);
    let frame = 0;
    const watch = () => {
      if (here() !== target) {
        setTarget(null);
        return;
      }
      frame = window.requestAnimationFrame(watch);
    };
    frame = window.requestAnimationFrame(watch);
    const landed = () => setTarget(null);
    window.addEventListener(NAVIGATED, landed);
    window.addEventListener("popstate", landed);
    return () => {
      window.removeEventListener(NAVIGATED, landed);
      window.removeEventListener("popstate", landed);
      window.clearTimeout(shown);
      window.clearTimeout(giveUp);
      window.cancelAnimationFrame(frame);
    };
  }, [target]);

  return (target && shownFor === target) || (busy > 0 && busyShownFor === busy) ? <span className={styles.bar} aria-hidden="true" /> : null;
}
