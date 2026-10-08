import { Suspense } from "react";
import type { Garment } from "@/features/garments/types";
import { ClosetGrid } from "@/features/garments/components/closet-grid";
import styles from "@/features/garments/components/closet.module.css";

interface ClosetPageProps {
  readonly garments: readonly Garment[];
}

export function ClosetPage({ garments }: ClosetPageProps) {
  const categoryCount = new Set(garments.map((garment) => garment.category)).size;

  return (
    <div className={styles.page}>
      <header className={styles.intro}>
        <p className={styles.eyebrow}>Personal index / 2026</p>
        <h1>Closet</h1>
        <div className={styles.introMeta}>
          <p>A quiet record of pieces already owned.</p>
          <dl>
            <div><dt>Pieces</dt><dd>{String(garments.length).padStart(2, "0")}</dd></div>
            <div><dt>Categories</dt><dd>{String(categoryCount).padStart(2, "0")}</dd></div>
          </dl>
        </div>
      </header>

      <Suspense fallback={<p className={styles.loading}>Preparing archive…</p>}>
        <ClosetGrid garments={garments} />
      </Suspense>
    </div>
  );
}
