import { Suspense } from "react";
import type { Garment } from "@/features/garments/types";
import { ClosetGrid } from "@/features/garments/components/closet-grid";
import styles from "@/features/garments/components/closet.module.css";

interface ClosetPageProps {
  readonly garments: readonly Garment[];
}

export function ClosetPage({ garments }: ClosetPageProps) {
  return (
    <div className={styles.page} data-closet-page>
      <Suspense fallback={<p className={styles.loading}>Preparing archive…</p>}>
        <ClosetGrid garments={garments} />
      </Suspense>
    </div>
  );
}
