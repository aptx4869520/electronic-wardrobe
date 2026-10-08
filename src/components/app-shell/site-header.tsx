import Link from "next/link";
import styles from "@/components/app-shell/app-shell.module.css";

const navigation = [
  { href: "/#archive", label: "Archive" },
  { href: "/#compose", label: "Compose" },
  { href: "/#about", label: "About" },
] as const;

export function SiteHeader() {
  return (
    <header className={styles.header}>
      <Link className={styles.mark} href="/" aria-label="Electronic Wardrobe home">EW—01</Link>
      <nav className={styles.navigation} aria-label="Primary navigation">
        {navigation.map((item) => <Link key={item.href} href={item.href}>{item.label}</Link>)}
      </nav>
      <Link className={styles.headerAction} href="/#archive">
        Enter archive <span aria-hidden="true">↘</span>
      </Link>
    </header>
  );
}
