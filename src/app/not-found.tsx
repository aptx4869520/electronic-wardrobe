import Link from "next/link";
import styles from "@/features/friends/components/invite-card.module.css";
import { getMessages } from "@/i18n/server";

// The site's own "not found" (2026-10-24). Next's built-in page brings a stylesheet that turns the
// text white in dark mode and stays in the document after moving on, which left later pages with
// white text; this one uses the site's colours.
export default async function NotFound() {
  const t = (await getMessages()).account.notFound;
  return (
    <div className={styles.card}>
      <p className={styles.eyebrow}>404</p>
      <h1>{t.title}</h1>
      <p className={styles.body}>{t.body}</p>
      <div className={styles.actions}>
        <Link href="/">{t.home}</Link>
      </div>
    </div>
  );
}
