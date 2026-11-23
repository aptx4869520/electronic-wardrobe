import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { PackingBoard } from "@/features/packing/components/packing-board";
import { createPostgresPackingRepository } from "@/features/packing/repositories/postgres-packing-repository";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { getMessages } from "@/i18n/server";
import styles from "@/features/packing/components/packing-board.module.css";

export const metadata: Metadata = {
  title: "Packing — Ordrobe",
  description: "Packing lists for your trips, from your own wardrobe.",
};

// Packing lists (ADR 0099): free, from the member's own pieces. Visitors see the demo wardrobe's
// sign-in note instead.
async function CurrentPacking() {
  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;
  const session = await getPersonalWorkspaceSession();
  if (wardrobe.kind !== "member" || session.kind !== "authenticated") {
    const t = (await getMessages()).compose.packing;
    return (
      <div className={styles.board}>
        <div>
          <h1 className={styles.title}>{t.title}</h1>
          <p className={styles.empty}>{t.visitorBefore}<Link href="/login?next=%2Fpacking">{t.signIn}</Link>{t.visitorAfter}</p>
        </div>
      </div>
    );
  }
  const lists = await createPostgresPackingRepository(runPostgresTransaction, session.context).list();
  return (
    <PackingBoard
      lists={lists}
      pieces={wardrobe.garments.map((garment) => ({ id: garment.id, name: garment.name, category: garment.category, imageUrl: garment.imageUrl }))}
    />
  );
}

export default function PackingRoute() {
  return (
    <Suspense fallback={null}>
      <CurrentPacking />
    </Suspense>
  );
}
