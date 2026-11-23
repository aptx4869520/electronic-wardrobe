"use client";

/* eslint-disable @next/next/no-img-element -- signed storage addresses, sized by CSS */
import type { ShareView } from "@/features/messages/server/shares";
import { useMessages } from "@/i18n/client";
import styles from "@/features/messages/components/chat.module.css";

// A shared look, piece or photo in a conversation (ADR 0095 phase 2). What it shows is read again by
// the server each time; something deleted or kept from friends shows as gone.
export function ShareCard({ share }: { readonly share: ShareView }) {
  const t = useMessages().people.messages;
  if ("gone" in share) {
    return <div className={styles.share} data-gone><p className={styles.shareGone}>{t.gone[share.kind]}</p></div>;
  }
  if (share.kind === "photo") {
    return <div className={styles.share} data-kind="photo"><img src={share.imageUrl} alt={t.sharedPhoto} className={styles.sharePhoto} /></div>;
  }
  if (share.kind === "piece") {
    return (
      <div className={styles.share} data-kind="piece">
        {share.imageUrl ? <img src={share.imageUrl} alt="" className={styles.sharePiece} /> : <span className={styles.sharePlaceholder} />}
        <p className={styles.shareCaption}><b>{share.name}</b><span>{t.kindLabel.piece}</span></p>
      </div>
    );
  }
  return (
    <div className={styles.share} data-kind="look">
      {share.pictureUrl ? (
        <img src={share.pictureUrl} alt="" className={styles.shareLook} />
      ) : (
        <span className={styles.shareStrip}>
          {share.pieces.slice(0, 4).map((piece, index) => piece.imageUrl
            ? <img key={index} src={piece.imageUrl} alt="" />
            : <span key={index} />)}
        </span>
      )}
      <p className={styles.shareCaption}><b>{share.name}</b><span>{t.pieces(share.pieces.length)}</span></p>
    </div>
  );
}
