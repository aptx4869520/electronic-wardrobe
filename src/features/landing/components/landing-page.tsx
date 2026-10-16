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

      <section className={styles.finalCta} id="about" aria-labelledby="final-title">
        <p className={styles.kicker}>Your wardrobe is already a collection.</p>
        <h2 id="final-title">Give it a place to live.</h2>
        <p className={styles.finalSummary}>
          Keep the pieces you own in view, then compose from what is already yours.
        </p>
      </section>
    </div>
  );
}
