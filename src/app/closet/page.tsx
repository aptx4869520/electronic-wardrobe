import type { Metadata } from "next";
import { ClosetPage } from "@/features/garments/components/closet-page";
import { repositories } from "@/lib/data/repositories";

export const metadata: Metadata = {
  title: "Closet — Electronic Wardrobe",
  description: "A quiet, filterable archive of the garments you own.",
};

export default async function ClosetRoute() {
  const garments = await repositories.garments.getByOwnerId("user_cielo");

  return <ClosetPage garments={garments} />;
}
