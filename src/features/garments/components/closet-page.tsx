import Link from "next/link";
import { Suspense } from "react";
import type { Garment } from "@/features/garments/types";
import { ClosetGrid } from "@/features/garments/components/closet-grid";
import styles from "@/features/garments/components/closet.module.css";

interface ClosetPageProps {
  readonly garments: readonly Garment[];
  // "demo": a signed-out visitor browsing the read-only demo wardrobe.
  readonly mode: "demo" | "member";
}

export function ClosetPage({ garments, mode }: ClosetPageProps) {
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

  return (
    <div className={styles.page} data-closet-page>
      <Suspense fallback={<p className={styles.loading}>Preparing archive…</p>}>
        <ClosetGrid garments={garments} canEdit={mode === "member"} />
      </Suspense>
      {mode === "demo" ? (
        <p className={styles.demoNotice}>
          Demo wardrobe · <Link href="/login?next=/closet">Sign in to build yours</Link>
        </p>
      ) : (
        <Link className={styles.addPiece} href="/closet/new">+ Add piece</Link>
      )}
    </div>
  );
}
