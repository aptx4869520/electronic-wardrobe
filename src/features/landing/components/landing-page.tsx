import type { Garment } from "@/features/garments/types";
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
      {/* The Kyoto shop film (LandingFilm, ADR 0034/0035) is set aside until its scroll animation is
          finished (owner, 2026-11-13); its component stays in this folder. */}
      <LandingWardrobe garments={garments} />
    </div>
  );
}
