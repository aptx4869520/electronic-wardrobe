import Link from "next/link";
import styles from "@/components/app-shell/app-shell.module.css";

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <p>Electronic Wardrobe</p>
      <nav aria-label="Footer navigation">
        <Link href="/closet">Closet</Link>
        <Link href="/outfits">Compose</Link>
        <Link href="/model">Model</Link>
        <Link href="/profile">Profile</Link>
      </nav>
      <p>v0.1 / Local prototype</p>
    </footer>
  );
}
