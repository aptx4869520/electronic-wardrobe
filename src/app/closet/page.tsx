import type { Metadata } from "next";
import { Suspense } from "react";
import { ClosetPage } from "@/features/garments/components/closet-page";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";
import { ClosetSourceSwitch } from "@/features/wishlist/components/closet-source-switch";
import { WishlistGrid } from "@/features/wishlist/components/wishlist-grid";
import { getWishlist } from "@/features/wishlist/server/wishlist";
import { WishesPanel } from "@/features/wishlist/components/wishes-panel";
import { createPostgresWishRepository } from "@/features/wishlist/repositories/postgres-wish-repository";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { readMemberBody } from "@/features/try-on/server/member-body";
import { PriceScope } from "@/features/preferences/components/price-format";
import { memberCurrency } from "@/features/preferences/server/member-preferences";
import { getMessages } from "@/i18n/server";
import { garmentHasPhoto } from "@/features/wardrobe/member-wardrobe";
import wishlistStyles from "@/features/wishlist/components/wishlist.module.css";
import styles from "@/features/garments/components/closet.module.css";

// Switching a packshot to the photo's own cutout (ADR 0074) may cut the photo out on request:
// background removal and the garment mask, up to about a minute when a model starts cold.
export const maxDuration = 120;

export const metadata: Metadata = {
  title: "Closet — Ordrobe",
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
    // The member's own wishes (ADR 0099) come first; friends' saved pieces below.
    const session = await getPersonalWorkspaceSession();
    const wishes = session.kind === "authenticated"
      ? await createPostgresWishRepository(runPostgresTransaction, session.context).list().catch(() => null)
      : null;
    // To wear a wish with (owner, 2026-11-23): the member's pieces that have a photo, on their own body.
    const body = wishes ? await readMemberBody({ workspaceId: wardrobe.ownerId }) : null;
    const ownPieces = wardrobe.garments.filter(garmentHasPhoto)
      .map((garment) => ({ id: garment.id, name: garment.name, category: garment.category, imageUrl: garment.imageUrl }));
    const currency = await memberCurrency(wardrobe.ownerId);
    return (
      <div className={wishlistStyles.page}>
        <ClosetSourceSwitch current="wishlist" />
        {wishes ? <PriceScope currency={currency}><WishesPanel wishes={wishes} pieces={ownPieces} body={body} /></PriceScope> : null}
        {wishes ? <h2 className={wishlistStyles.sectionHead}>{(await getMessages()).wishes.savedFromFriends}</h2> : null}
        {pieces ? <WishlistGrid pieces={pieces} compact={wishes !== null} /> : <WardrobeUnavailable reason="unavailable" />}
      </div>
    );
  }
  // The member's prices in the currency they chose (owner, 2026-11-23).
  const currency = await memberCurrency(wardrobe.ownerId);
  return (
    <PriceScope currency={currency}>
      <ClosetSourceSwitch current="mine" />
      <ClosetPage garments={wardrobe.garments} looks={wardrobe.outfits} mode="member" />
    </PriceScope>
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
