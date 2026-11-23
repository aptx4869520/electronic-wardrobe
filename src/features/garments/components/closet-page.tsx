import Link from "next/link";
import { Suspense } from "react";
import type { Garment } from "@/features/garments/types";
import type { Outfit } from "@/features/outfits/types";
import { ClosetGrid, ClosetLoading } from "@/features/garments/components/closet-grid";
import { getMessages } from "@/i18n/server";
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

export async function ClosetPage({ garments, mode, ownerName, looks = [] }: ClosetPageProps) {
  const t = (await getMessages()).closet.page;
  if (mode === "member" && garments.length === 0) {
    return (
      <div className={styles.page} data-closet-page>
        <div className={styles.emptyWardrobe}>
          <p className={styles.emptyEyebrow}>{t.eyebrow}</p>
          <h1>{t.emptyTitle}</h1>
          <p>{t.emptyBody}</p>
          <Link className={styles.addFirst} href="/closet/new">{t.addFirst}</Link>
        </div>
      </div>
    );
  }

  if (mode === "friend" && garments.length === 0) {
    return (
      <div className={styles.page} data-closet-page>
        <div className={styles.emptyWardrobe}>
          <p className={styles.emptyEyebrow}>{t.friendEyebrow(ownerName ?? "")}</p>
          <h1>{t.emptyTitle}</h1>
          <p>{t.friendEmptyBody(ownerName ?? "")}</p>
          <Link className={styles.addFirst} href="/friends">{t.backToFriends}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page} data-closet-page>
      <Suspense fallback={<ClosetLoading />}>
        <ClosetGrid garments={garments} looks={looks} canEdit={mode === "member"} initialView={mode === "friend" ? "grid" : "circle"} />
      </Suspense>
      {mode === "demo" ? (
        <p className={styles.demoNotice}>
          {t.demoNotice}<Link href="/login?next=/closet">{t.demoSignIn}</Link>
        </p>
      ) : mode === "friend" ? null : (
        <Link className={`${styles.addPiece} ${reveal.reveal}`} href="/closet/new">
          <span className={reveal.label}>{t.addPiece}</span>
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </Link>
      )}
    </div>
  );
}
