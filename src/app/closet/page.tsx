import type { Metadata } from "next";
import { Suspense } from "react";
import { ClosetPage } from "@/features/garments/components/closet-page";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";
import styles from "@/features/garments/components/closet.module.css";

export const metadata: Metadata = {
  title: "Closet — Electronic Wardrobe",
  description: "A quiet, filterable archive of the garments you own.",
};

// Reads the session cookie, so it streams in after the static shell.
async function CurrentCloset() {
  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;

  return <ClosetPage garments={wardrobe.garments} looks={wardrobe.outfits} mode={wardrobe.kind} />;
}

export default function ClosetRoute() {
  return (
    <Suspense fallback={<p className={styles.loading}>Preparing archive…</p>}>
      <CurrentCloset />
    </Suspense>
  );
}
