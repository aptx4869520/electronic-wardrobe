import { GarmentImage } from "@/features/garments/components/garment-image";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { Garment } from "@/features/garments/types";
import type { Outfit } from "@/features/outfits/types";
import styles from "@/features/profile/components/profile-page.module.css";

interface ProfileOutfit {
  readonly outfit: Outfit;
  readonly garments: readonly Garment[];
}

interface ProfileOverviewProps {
  readonly garmentCount: number;
  readonly friendCount: number;
  readonly lookCount: number;
  // The most recent few; all of them are on Model.
  readonly outfits: readonly ProfileOutfit[];
}

// The profile's Overview (ADR 0031, 0046): what the wardrobe holds, each count leading to its page,
// and the latest looks.
export function ProfileOverview({ garmentCount, friendCount, lookCount, outfits }: ProfileOverviewProps) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    <div className={styles.page}>
      <dl className={styles.stats}>
        <div><dt><Link href="/closet">Pieces</Link></dt><dd>{pad(garmentCount)}</dd></div>
        <div><dt><Link href="/model">Looks</Link></dt><dd>{pad(lookCount)}</dd></div>
        <div><dt><Link href="/friends">Friends</Link></dt><dd>{pad(friendCount)}</dd></div>
      </dl>

      <section className={styles.looks} aria-labelledby="recorded-looks-title">
        <header className={styles.looksHeader}>
          <p>Latest</p>
          <h2 id="recorded-looks-title">Recent looks.</h2>
          {lookCount > outfits.length ? <Link href="/model">All {lookCount} looks on Model</Link> : null}
        </header>

        {outfits.length === 0 ? (
          <p className={styles.bio}>No looks yet. Compose one from your pieces and save it.</p>
        ) : null}
        <ol className={styles.lookList}>
          {outfits.map(({ outfit, garments }, outfitIndex) => (
            <li key={outfit.id}>
              <div className={styles.lookNumber}>{String(outfitIndex + 1).padStart(2, "0")}</div>
              <div
                className={styles.lookPreview}
                role="img"
                aria-label={`${outfit.name}: ${garments.map((garment) => garment.name).join(", ")}`}
              >
                {garments.map((garment, garmentIndex) => (
                  <figure
                    className={styles.previewPiece}
                    style={{ "--preview-index": garmentIndex } as CSSProperties}
                    key={garment.id}
                  >
                    <GarmentImage src={garment.imageUrl} alt="" fill sizes="(max-width: 700px) 34vw, 18vw" />
                  </figure>
                ))}
              </div>
              <div className={styles.lookCopy}>
                <p>{outfit.name}</p>
                <span>{garments.length} pieces</span>
                <ul>
                  {garments.map((garment) => <li key={garment.id}>{garment.name}</li>)}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
