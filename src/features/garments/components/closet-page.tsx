import Link from "next/link";
import { Suspense } from "react";
import type { Garment } from "@/features/garments/types";
import type { Outfit } from "@/features/outfits/types";
import { ClosetGrid } from "@/features/garments/components/closet-grid";
import styles from "@/features/garments/components/closet.module.css";
import reveal from "@/components/reveal-label/reveal-label.module.css";

interface ClosetPageProps {
  readonly garments: readonly Garment[];
  // "demo": a signed-out visitor browsing the read-only demo wardrobe.
  // "friend": a friend's wardrobe they share with the member, read-only (ADR 0023).
  readonly mode: "demo" | "member" | "friend";
  readonly ownerName?: string;
  // Saved looks, used to put the most worn pieces on the circle when there are many.
  readonly looks?: readonly Outfit[];
}

export function ClosetPage({ garments, mode, ownerName, looks = [] }: ClosetPageProps) {
  if (mode === "member" && garments.length === 0) {
    return (
      <div className={styles.page} data-closet-page>
        <div className={styles.emptyWardrobe}>
          <p className={styles.emptyEyebrow}>Your wardrobe</p>
          <h1>Nothing here yet.</h1>
          <p>Pieces you add will appear here, ready to compose into looks and view in 3D.</p>
          <Link className={styles.addFirst} href="/closet/new">Add your first piece</Link>
        </div>
      </div>
    );
  }

  if (mode === "friend" && garments.length === 0) {
    return (
      <div className={styles.page} data-closet-page>
        <div className={styles.emptyWardrobe}>
          <p className={styles.emptyEyebrow}>{ownerName}&rsquo;s wardrobe</p>
          <h1>Nothing here yet.</h1>
          <p>Pieces {ownerName} adds will appear here.</p>
          <Link className={styles.addFirst} href="/friends">Back to friends</Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page} data-closet-page>
      <Suspense fallback={<p className={styles.loading}>Preparing archive…</p>}>
        <ClosetGrid garments={garments} looks={looks} canEdit={mode === "member"} />
      </Suspense>
      {mode === "demo" ? (
        <p className={styles.demoNotice}>
          Demo wardrobe · <Link href="/login?next=/closet">Sign in to build yours</Link>
        </p>
      ) : mode === "friend" ? (
        <p className={styles.demoNotice}>
          {ownerName}&rsquo;s wardrobe · <Link href="/friends">Back to friends</Link>
        </p>
      ) : (
        <Link className={`${styles.addPiece} ${reveal.reveal}`} href="/closet/new">
          <span className={reveal.label}>Add piece</span>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </Link>
      )}
    </div>
  );
}
