"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import styles from "@/components/app-shell/app-shell.module.css";

const navigation = [
  { href: "/closet", label: "Closet" },
  { href: "/#compose", label: "Compose" },
  { href: "/#about", label: "About" },
] as const;

function subscribeToHash(onStoreChange: () => void) {
  window.addEventListener("hashchange", onStoreChange);
  window.addEventListener("popstate", onStoreChange);

  return () => {
    window.removeEventListener("hashchange", onStoreChange);
    window.removeEventListener("popstate", onStoreChange);
  };
}

function getHashSnapshot() {
  return window.location.hash;
}

function getServerHashSnapshot() {
  return "";
}

export function SiteHeader() {
  const pathname = usePathname();
  const hash = useSyncExternalStore(subscribeToHash, getHashSnapshot, getServerHashSnapshot);
  const [sectionNavigationPending, setSectionNavigationPending] = useState(false);
  const page = pathname === "/closet" ? "closet" : pathname === "/" ? "home" : "default";
  const isHome = pathname === "/" && hash === "" && !sectionNavigationPending;
  const tone = isHome ? "inverse" : "default";

  useEffect(() => {
    function syncSectionNavigation() {
      setSectionNavigationPending(window.location.hash !== "");
    }

    window.addEventListener("hashchange", syncSectionNavigation);
    window.addEventListener("popstate", syncSectionNavigation);

    return () => {
      window.removeEventListener("hashchange", syncSectionNavigation);
      window.removeEventListener("popstate", syncSectionNavigation);
    };
  }, []);

  return (
    <header className={styles.header} data-page={page} data-tone={tone}>
      <Link
        className={styles.mark}
        href="/"
        aria-label="Electronic Wardrobe home"
        onClick={() => setSectionNavigationPending(false)}
      >
        EW—01
      </Link>
      <nav className={styles.navigation} aria-label="Primary navigation">
        {navigation.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setSectionNavigationPending(item.href.startsWith("/#"))}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <div className={styles.headerControls}>
        <div id="closet-view-toggle-slot" className={styles.closetViewSlot} />
        <Link
          className={styles.headerAction}
          href="/closet"
          onClick={() => setSectionNavigationPending(false)}
        >
          Enter archive <span aria-hidden="true">↘</span>
        </Link>
      </div>
    </header>
  );
}
