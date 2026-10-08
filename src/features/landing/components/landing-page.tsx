import Link from "next/link";
import type { Garment } from "@/features/garments/types";
import { LandingHero } from "@/features/landing/components/landing-hero";
import type { Outfit } from "@/features/outfits/types";
import styles from "@/features/landing/components/landing.module.css";

interface LandingPageProps {
  readonly garments: readonly Garment[];
  readonly outfits: readonly Outfit[];
}

export function LandingPage({ garments, outfits }: LandingPageProps) {
  const featuredOutfit = outfits[0];
  const featuredPieces = featuredOutfit
    ? featuredOutfit.garmentIds
        .map((id) => garments.find((garment) => garment.id === id))
        .filter((garment): garment is Garment => Boolean(garment))
    : [];

  return (
    <div className={styles.page} data-home-page>
      <LandingHero garmentCount={garments.length} outfitCount={outfits.length} />

      <section className={styles.archive} id="archive" aria-labelledby="archive-title">
        <div className={styles.sectionLabel}><p>Archive</p><span>01</span></div>
        <div className={styles.archiveCopy}>
          <p className={styles.kicker}>Every piece, held in view.</p>
          <h2 id="archive-title">A clear record of what belongs to you.</h2>
          <p>
            Organise garments by category, material, colour, and season without losing
            the character of the piece itself.
          </p>
        </div>
        <dl className={styles.archiveIndex}>
          <div><dt>Pieces recorded</dt><dd>{String(garments.length).padStart(2, "0")}</dd></div>
          <div><dt>Categories</dt><dd>{String(new Set(garments.map((item) => item.category)).size).padStart(2, "0")}</dd></div>
          <div><dt>Source</dt><dd>Personal</dd></div>
        </dl>
      </section>

      <section className={styles.compose} id="compose" aria-labelledby="compose-title">
        <div className={styles.sectionLabel}><p>Compose</p><span>02</span></div>
        <div className={styles.composeHeading}>
          <p className={styles.kicker}>Pieces become a point of view.</p>
          <h2 id="compose-title">Build an outfit from the archive you already own.</h2>
        </div>
        <div className={styles.outfitIndex}>
          <p>{featuredOutfit?.name ?? "Selected outfit"}</p>
          <ol>
            {featuredPieces.map((garment, index) => (
              <li key={garment.id}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <strong>{garment.name}</strong>
                <small>{garment.category}</small>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={styles.finalCta} id="about" aria-labelledby="final-title">
        <p className={styles.kicker}>Your wardrobe is already a collection.</p>
        <h2 id="final-title">Give it a place to live.</h2>
        <Link href="/closet">Enter the archive <span aria-hidden="true">↘</span></Link>
      </section>
    </div>
  );
}
