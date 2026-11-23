"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setGarmentHiddenFromFriends } from "@/features/garments/actions/garment-actions";
import { GarmentImage } from "@/features/garments/components/garment-image";
import { useMessages } from "@/i18n/client";
import styles from "@/features/profile/components/profile-shell.module.css";

// Pieces kept from friends (ADR 0030), with a way to show each again. Hiding is done from a
// piece's detail in the Closet.
export function HiddenPieces({ pieces }: {
  readonly pieces: readonly { readonly id: string; readonly name: string; readonly imageUrl: string }[];
}) {
  const router = useRouter();
  const t = useMessages().closet.hidden;
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  if (pieces.length === 0) {
    return <p className={styles.muted}>{t.allVisible}</p>;
  }
  return (
    <>
      <ul className={styles.pieceList}>
        {pieces.map((piece) => (
          <li key={piece.id}>
            <span className={styles.pieceThumb}>
              <GarmentImage src={piece.imageUrl} alt="" fill sizes="48px" />
            </span>
            <span>{piece.name}</span>
            <button
              type="button"
              disabled={pending}
              onClick={() => startTransition(async () => {
                const result = await setGarmentHiddenFromFriends({ garmentId: piece.id, hidden: false });
                setMessage(result.ok ? t.visibleAgain(piece.name) : result.message);
                if (result.ok) router.refresh();
              })}
            >
              {t.show}
            </button>
          </li>
        ))}
      </ul>
      <p className={styles.muted} aria-live="polite">{message}</p>
    </>
  );
}
