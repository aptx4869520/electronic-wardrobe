"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import styles from "@/components/app-shell/app-shell.module.css";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { WardrobeMark } from "@/components/app-shell/wardrobe-mark";
import { AuthNavAction } from "@/features/auth/components/auth-nav-action";
import { useMessages } from "@/i18n/client";
import { CalendarTabIcon, ClosetTabIcon, ComposeTabIcon, ModelTabIcon, PhotosTabIcon } from "@/components/app-shell/tab-icons";

// On a phone the same pages move to a tab bar at the bottom of the screen (ADR 0071).
// Labels come from the page's language (owner, 2026-11-23).
const navigation = [
  { href: "/closet", key: "closet", Icon: ClosetTabIcon },
  { href: "/outfits", key: "compose", Icon: ComposeTabIcon },
  { href: "/model", key: "model", Icon: ModelTabIcon },
  { href: "/photos", key: "photos", Icon: PhotosTabIcon },
  { href: "/calendar", key: "calendar", Icon: CalendarTabIcon },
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
  const t = useMessages().nav;
  const hash = useSyncExternalStore(subscribeToHash, getHashSnapshot, getServerHashSnapshot);
  const [navigationIntent, setNavigationIntent] = useState<"home" | "section" | null>(null);
  const page = pathname === "/closet"
    ? "closet"
    : pathname === "/outfits"
      ? "outfits"
      : pathname === "/model"
        ? "model"
        : pathname === "/photos"
        ? "photos"
        : pathname === "/calendar"
        ? "calendar"
        : pathname === "/profile"
        ? "profile"
        : pathname === "/"
          ? "home"
          : "default";
  const isHome = pathname === "/"
    && (navigationIntent === "home" || (navigationIntent === null && hash === ""));
  const tone = isHome ? "inverse" : "default";
  useEffect(() => {
    function syncNavigation() {
      setNavigationIntent(null);
    }

    window.addEventListener("hashchange", syncNavigation);
    window.addEventListener("popstate", syncNavigation);

    return () => {
      window.removeEventListener("hashchange", syncNavigation);
      window.removeEventListener("popstate", syncNavigation);
    };
  }, []);

  return (
    <>
    <header className={styles.header} data-page={page} data-tone={tone}>
      <Link
        // The site's name stays on the home page; elsewhere the logo alone, named on hover.
        className={pathname === "/" ? styles.mark : `${styles.mark} ${reveal.reveal}`}
        href="/"
        aria-label={t.homeLabel}
        onClick={(event) => {
          setNavigationIntent("home");
          if (event.detail > 0) event.currentTarget.blur();
        }}
      >
        <WardrobeMark />
        {/* The site's name on the home page; elsewhere the same link reads as the way back. */}
        <span className={pathname === "/" ? styles.markText : `${styles.markText} ${reveal.label} ${reveal.labelAfter}`}>
          {pathname === "/" ? "Ordrobe" : t.home}
        </span>
      </Link>
      <nav className={styles.navigation} aria-label={t.primary}>
        {navigation.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={pathname === item.href ? "page" : undefined}
            onClick={(event) => {
              setNavigationIntent(null);
              // A pointer click should not leave the link focused (a keyboard press keeps focus).
              if (event.detail > 0) event.currentTarget.blur();
            }}
          >
            {/* The current page sits on a pill that slides to the next page when you move. */}
            {pathname === item.href ? (
              <motion.span
                className={styles.navActive}
                layoutId="nav-active"
                transition={{ type: "spring", stiffness: 420, damping: 36 }}
              />
            ) : null}
            <span className={styles.navLabel}>{t[item.key]}</span>
          </Link>
        ))}
      </nav>
      <div className={styles.headerControls}>
        <div id="closet-view-toggle-slot" className={styles.closetViewSlot} />
        <AuthNavAction />
      </div>
    </header>
    {/* Phones only (hidden by CSS elsewhere): one tap to any main page, within thumb's reach. */}
    <nav className={styles.tabBar} aria-label={t.primary}>
      {navigation.map(({ href, key, Icon }) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}
          onClick={(event) => { setNavigationIntent(null); if (event.detail > 0) event.currentTarget.blur(); }}>
          {pathname === href ? (
            <motion.span className={styles.tabActive} layoutId="tab-active" transition={{ type: "spring", stiffness: 420, damping: 36 }} />
          ) : null}
          <Icon />
          <span>{t[key]}</span>
        </Link>
      ))}
    </nav>
    </>
  );
}
