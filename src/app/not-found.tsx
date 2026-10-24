import Link from "next/link";
import styles from "@/features/friends/components/invite-card.module.css";

// The site's own "not found" (2026-10-24). Next's built-in page brings a stylesheet that turns the
// text white in dark mode and stays in the document after moving on, which left later pages with
// white text; this one uses the site's colours.
export default function NotFound() {
  return (
    <div className={styles.card}>
      <p className={styles.eyebrow}>404</p>
      <h1>This page is not here.</h1>
      <p className={styles.body}>The link may be old, or the page was moved.</p>
      <div className={styles.actions}>
        <Link href="/">Go to the start</Link>
      </div>
    </div>
  );
}
