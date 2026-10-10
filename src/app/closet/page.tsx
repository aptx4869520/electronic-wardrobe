import type { Metadata } from "next";
import { ClosetPage } from "@/features/garments/components/closet-page";
import { loadGarmentArchive } from "@/features/garments/services/garment-access";
import { repositories } from "@/lib/data/repositories";

export const metadata: Metadata = {
  title: "Closet — Electronic Wardrobe",
  description: "A quiet, filterable archive of the garments you own.",
};

export default async function ClosetRoute() {
  const archive = await loadGarmentArchive("user_cielo", repositories.garments);

  return <ClosetPage garments={archive.garments} />;
}
