import type { Metadata } from "next";
import { Suspense } from "react";
import { ClosetPage } from "@/features/garments/components/closet-page";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";
import { ClosetSourceSwitch } from "@/features/wishlist/components/closet-source-switch";
import { WishlistGrid } from "@/features/wishlist/components/wishlist-grid";
import { getWishlist } from "@/features/wishlist/server/wishlist";
import wishlistStyles from "@/features/wishlist/components/wishlist.module.css";
import styles from "@/features/garments/components/closet.module.css";

// Switching a packshot to the photo's own cutout (ADR 0074) may cut the photo out on request:
// background removal and the garment mask, up to about a minute when a model starts cold.
export const maxDuration = 120;

export const metadata: Metadata = {
  title: "Closet — Electronic Wardrobe",
  description: "A quiet, filterable archive of the garments you own.",
};

// Reads the session cookie, so it streams in after the static shell.
// `?view=wishlist`: friends' pieces the member saved (ADR 0045), beside their own.
async function CurrentCloset({ searchParams }: { readonly searchParams: ClosetRouteProps["searchParams"] }) {
  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;
  if (wardrobe.kind !== "member") return <ClosetPage garments={wardrobe.garments} looks={wardrobe.outfits} mode={wardrobe.kind} />;

  if ((await searchParams).view === "wishlist") {
    const pieces = await getWishlist();
    return (
      <div className={wishlistStyles.page}>
        <ClosetSourceSwitch current="wishlist" />
        {pieces ? <WishlistGrid pieces={pieces} /> : <WardrobeUnavailable reason="unavailable" />}
      </div>
    );
  }
  return (
    <>
      <ClosetSourceSwitch current="mine" />
      <ClosetPage garments={wardrobe.garments} looks={wardrobe.outfits} mode="member" />
    </>
  );
}

interface ClosetRouteProps {
  readonly searchParams: Promise<{ readonly view?: string | string[] }>;
}

export default function ClosetRoute({ searchParams }: ClosetRouteProps) {
  return (
    <Suspense fallback={<p className={styles.loading}>Preparing archive…</p>}>
      <CurrentCloset searchParams={searchParams} />
    </Suspense>
  );
}
