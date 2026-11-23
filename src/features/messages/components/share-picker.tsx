"use client";

/* eslint-disable @next/next/no-img-element -- signed storage addresses, sized by CSS */
import { useEffect, useState } from "react";
import { getShareChoices } from "@/features/messages/actions/messages";
import type { ShareKind } from "@/features/messages/repositories/postgres-message-repository";
import { listSavedPhotos } from "@/features/try-on/actions/photo-try-on";
import { useMessages } from "@/i18n/client";
import styles from "@/features/messages/components/chat.module.css";

type Choices = {
  readonly looks: readonly { readonly id: string; readonly name: string; readonly pictureUrl: string | null; readonly pieces: readonly { readonly imageUrl: string | null }[] }[];
  readonly pieces: readonly { readonly id: string; readonly name: string; readonly imageUrl: string | null }[];
  readonly photos: readonly { readonly id: string; readonly imageUrl: string }[];
};

// The "+" beside the message box (ADR 0095 phase 2): one of the member's own looks, pieces or kept
// photos. Pieces kept from friends, and looks with one, are not offered (the server checks again).
// A photo shows the member's body, so a note says so before it is sent (ADR 0078).
export function SharePicker({ onPick, onClose }: {
  readonly onPick: (share: { readonly kind: ShareKind; readonly refId: string }) => void;
  readonly onClose: () => void;
}) {
  const t = useMessages().people.messages;
  const [tab, setTab] = useState<ShareKind>("look");
  const [choices, setChoices] = useState<Choices | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    Promise.all([getShareChoices(), listSavedPhotos()])
      .then(([wardrobe, photos]) => {
        if (!current) return;
        if (!wardrobe) { setFailed(true); return; }
        setChoices({ ...wardrobe, photos: (photos ?? []).map((photo) => ({ id: photo.id, imageUrl: photo.imageUrl })) });
      })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, []);

  const items = !choices ? [] : tab === "look"
    ? choices.looks.map((look) => ({ id: look.id, name: look.name, imageUrl: look.pictureUrl ?? look.pieces.find((piece) => piece.imageUrl)?.imageUrl ?? null }))
    : tab === "piece"
      ? choices.pieces
      : choices.photos.map((photo) => ({ id: photo.id, name: "", imageUrl: photo.imageUrl }));

  return (
    <div className={styles.picker} role="dialog" aria-label={t.shareTitle}>
      <div className={styles.pickerHead}>
        <div className={styles.pickerTabs} role="tablist">
          {(["look", "piece", "photo"] as const).map((kind) => (
            <button key={kind} type="button" role="tab" aria-selected={tab === kind} onClick={() => setTab(kind)}>{t.kindTab[kind]}</button>
          ))}
        </div>
        <button type="button" className={styles.pickerClose} aria-label={t.close} onClick={onClose}>×</button>
      </div>
      {tab === "photo" ? <p className={styles.pickerNote}>{t.photoNote}</p> : null}
      {failed ? <p className={styles.pickerNote}>{t.failed}</p> : !choices ? <p className={styles.pickerNote}>{t.loading}</p> : items.length === 0 ? (
        <p className={styles.pickerNote}>{t.nothingToShare[tab]}</p>
      ) : (
        <ul className={styles.pickerGrid}>
          {items.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => onPick({ kind: tab, refId: item.id })} aria-label={item.name || t.kindTab.photo}>
                {item.imageUrl ? <img src={item.imageUrl} alt="" /> : <span className={styles.sharePlaceholder} />}
                {item.name ? <span>{item.name}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
