import type { Garment } from "@/features/garments/types";
import { LandingFilm } from "@/features/landing/components/landing-film";
import { LandingHero } from "@/features/landing/components/landing-hero";
import { LandingWardrobe } from "@/features/landing/components/landing-wardrobe";
import styles from "@/features/landing/components/landing.module.css";

interface LandingPageProps {
  readonly garments: readonly Garment[];
}

export function LandingPage({ garments }: LandingPageProps) {
  return (
    <div className={styles.page} data-home-page>
      <LandingHero />
      <LandingFilm />

      <LandingWardrobe garments={garments} />
    </div>
  );
}
