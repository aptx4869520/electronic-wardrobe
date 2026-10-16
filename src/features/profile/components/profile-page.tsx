import { GarmentImage } from "@/features/garments/components/garment-image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { Garment } from "@/features/garments/types";
import type { Outfit } from "@/features/outfits/types";
import { LogoutButton } from "@/features/auth/components/logout-button";
import styles from "@/features/profile/components/profile-page.module.css";

interface ProfileOutfit {
  readonly outfit: Outfit;
  readonly garments: readonly Garment[];
}

interface ProfilePageProps {
  readonly displayName: string;
  readonly garmentCount: number;
  readonly categoryCount: number;
  readonly outfits: readonly ProfileOutfit[];
  // The friends panel, rendered by the route (it needs the member's session).
  readonly friends?: ReactNode;
}

function getInitials(displayName: string) {
  return displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function ProfilePage({ displayName, garmentCount, categoryCount, outfits, friends }: ProfilePageProps) {
  return (
    <div className={styles.page}>
      <section className={styles.identity} aria-labelledby="profile-title">
        <div className={styles.monogram} aria-hidden="true">
          <span>{getInitials(displayName)}</span>
          <small>Personal archive</small>
        </div>

        <div className={styles.identityCopy}>
          <p className={styles.eyebrow}>Collection colophon</p>
          <h1 id="profile-title">{displayName}</h1>
          <p className={styles.bio}>A personal record of garments and composed looks.</p>
          <div className={styles.profileActions}>
            <Link href="/closet">Open closet <span aria-hidden="true">↘</span></Link>
            <Link href="/outfits">Compose a look <span aria-hidden="true">↘</span></Link>
            <LogoutButton />
          </div>
        </div>

        <dl className={styles.stats}>
          <div><dt>Pieces</dt><dd>{String(garmentCount).padStart(2, "0")}</dd></div>
          <div><dt>Categories</dt><dd>{String(categoryCount).padStart(2, "0")}</dd></div>
          <div><dt>Recorded looks</dt><dd>{String(outfits.length).padStart(2, "0")}</dd></div>
        </dl>
      </section>

      {friends}

      <section className={styles.looks} aria-labelledby="recorded-looks-title">
        <header className={styles.looksHeader}>
          <p>Recorded combinations</p>
          <h2 id="recorded-looks-title">Looks in the archive.</h2>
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
