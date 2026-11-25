import type { Metadata } from "next";
import { Suspense } from "react";
import { ClosetPage } from "@/features/garments/components/closet-page";
import { ClosetLoading } from "@/features/garments/components/closet-grid";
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
import { ArchiveAccess } from "@/features/garments/components/archive-access";
import { ArchiveGrid } from "@/features/garments/components/archive-grid";
import { archiveAllowed } from "@/features/garments/server/archive-access";
import archiveStyles from "@/features/garments/components/archive.module.css";
import wishlistStyles from "@/features/wishlist/components/wishlist.module.css";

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
  // The archive is for Plus and Pro (owner, 2026-11-26); after a downgrade it is hidden, not removed.
  const allowed = await archiveAllowed(wardrobe.ownerId, wardrobe.viewer).catch(() => false);
  const view = (await searchParams).view;

  if (view === "archive") {
    const t = (await getMessages()).closet.archive;
    const currency = await memberCurrency(wardrobe.ownerId);
    return (
      <PriceScope currency={currency}>
        {/* The same page frame as the Wishlist side: room under the fixed Mine / Wishlist / Archive switch. */}
        <div className={wishlistStyles.page}>
          <ClosetSourceSwitch current="archive" archive={allowed} />
          {allowed ? <ArchiveGrid pieces={wardrobe.archived} /> : (
            <p className={archiveStyles.notice}>
              {wardrobe.archived.length > 0 ? t.hiddenAfterDowngrade(wardrobe.archived.length) : t.plusOnly}
            </p>
          )}
        </div>
      </PriceScope>
    );
  }

  if (view === "wishlist") {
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
        <ClosetSourceSwitch current="wishlist" archive={allowed} />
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
      <ClosetSourceSwitch current="mine" archive={allowed} />
      <ArchiveAccess allowed={allowed}>
        <ClosetPage garments={wardrobe.garments} looks={wardrobe.outfits} mode="member" />
      </ArchiveAccess>
    </PriceScope>
  );
}

interface ClosetRouteProps {
  readonly searchParams: Promise<{ readonly view?: string | string[] }>;
}

export default function ClosetRoute({ searchParams }: ClosetRouteProps) {
  return (
    <Suspense fallback={<ClosetLoading />}>
      <CurrentCloset searchParams={searchParams} />
    </Suspense>
  );
}
