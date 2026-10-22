import Link from "next/link";
import styles from "@/features/wishlist/components/wishlist.module.css";

// A member's closet has two sides (ADR 0045): their own pieces, and friends' pieces they saved.
export function ClosetSourceSwitch({ current }: { readonly current: "mine" | "wishlist" }) {
  return (
    <nav className={styles.sourceSwitch} aria-label="Closet">
      <Link href="/closet" aria-current={current === "mine" ? "page" : undefined}>Mine</Link>
      <Link href="/closet?view=wishlist" aria-current={current === "wishlist" ? "page" : undefined}>Wishlist</Link>
    </nav>
  );
}
