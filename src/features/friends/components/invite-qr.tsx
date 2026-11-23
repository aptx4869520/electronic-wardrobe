"use client";

import QRCode from "qrcode";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { useMessages } from "@/i18n/client";
import styles from "@/features/friends/components/invite-qr.module.css";

// The invite link as a QR code (owner, 2026-10-24): a friend points their phone's camera at it and the
// invite opens. Drawn in the browser from the link alone; nothing is sent anywhere to make it.
export function InviteQr({ link, instant, onClose }: {
  readonly link: string;
  // The link carries a fresh pass: scanning makes you friends at once.
  readonly instant: boolean;
  readonly onClose: () => void;
}) {
  const t = useMessages().people.friends.qr;
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    QRCode.toString(link, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#111111", light: "#ffffff" } })
      .then((markup) => {
        if (current) setSvg(markup);
      })
      .catch(() => {
        if (current) setSvg(null);
      });
    return () => {
      current = false;
    };
  }, [link]);

  return (
    <motion.div
      className={styles.card}
      role="dialog"
      aria-label={t.aria}
      initial={{ opacity: 0, scale: 0.94, y: -6 }}
      animate={{ opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 520, damping: 19, mass: 0.7 } }}
      exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }}
    >
      {/* The library's own SVG of our link; it holds no outside content. */}
      {svg ? <div className={styles.code} dangerouslySetInnerHTML={{ __html: svg }} /> : <div className={styles.code} aria-busy="true" />}
      <div className={styles.copy}>
        <p className={styles.title}>{t.title}</p>
        <p className={styles.note}>
          {instant
            ? t.noteInstant
            : t.note}
        </p>
        <button type="button" onClick={onClose}>{t.done}</button>
      </div>
    </motion.div>
  );
}
