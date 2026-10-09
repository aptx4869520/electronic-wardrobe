"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "@/components/app-shell/app-shell.module.css";

const navigation = [
  { href: "/closet", label: "Closet" },
  { href: "/#compose", label: "Compose" },
  { href: "/#about", label: "About" },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const isHome = pathname === "/";

  return (
    <header className={styles.header} data-home={isHome}>
      <Link className={styles.mark} href="/" aria-label="Electronic Wardrobe home">EW—01</Link>
      <nav className={styles.navigation} aria-label="Primary navigation">
        {navigation.map((item) => <Link key={item.href} href={item.href}>{item.label}</Link>)}
      </nav>
      <div className={styles.headerControls}>
        <div id="closet-view-toggle-slot" className={styles.closetViewSlot} />
        <Link className={styles.headerAction} href="/closet">
          Enter archive <span aria-hidden="true">↘</span>
        </Link>
      </div>
    </header>
  );
}
