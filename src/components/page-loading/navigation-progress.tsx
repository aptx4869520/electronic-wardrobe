"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "@/components/page-loading/page-loading.module.css";

// A bar along the top from the moment a link inside the site is pressed until the new page's address
// is in place (owner, 2026-10-24). It does not wait for the server, so every navigation answers at
// once, including ones whose loading outline has not arrived yet.
export function NavigationProgress() {
  const pathname = usePathname();
  const [going, setGoing] = useState<string | null>(null);

  useEffect(() => {
    // In the capture phase: next/link cancels the click to navigate in the page, which a listener
    // further along would take for a press that went nowhere.
    function onClick(event: MouseEvent) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element).closest("a");
      if (!link || link.target || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      setGoing(url.pathname);
    }
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // The new address is in place: the bar finishes. A press that changed nothing stops after a while.
  const [settledAt, setSettledAt] = useState(pathname);
  if (settledAt !== pathname) {
    setSettledAt(pathname);
    setGoing(null);
  }
  useEffect(() => {
    if (!going) return;
    const timer = window.setTimeout(() => setGoing(null), 15_000);
    return () => window.clearTimeout(timer);
  }, [going]);

  return going ? <span className={styles.bar} aria-hidden="true" /> : null;
}
