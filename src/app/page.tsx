import { LandingPage } from "@/features/landing/components/landing-page";
import { repositories } from "@/lib/data/repositories";

export default async function Home() {
  const garments = await repositories.garments.getByOwnerId("user_cielo");
  return <LandingPage garments={garments} />;
}
