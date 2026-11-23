import { motion } from "motion/react";
import { useEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import { CloseIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { GarmentDetailContent } from "@/features/garments/components/garment-detail-content";
import type { Garment } from "@/features/garments/types";
import { useMessages } from "@/i18n/client";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";

interface GarmentDetailModalProps {
  readonly garment: Garment;
  readonly canEdit: boolean;
  // Brands the member has written in before (ownBrands), for the Brand list.
  readonly ownBrands?: readonly string[];
  readonly onClose: () => void;
  readonly returnFocusRef: RefObject<HTMLElement | null>;
  readonly fallbackFocusRef: RefObject<HTMLElement | null>;
}

export function GarmentDetailModal({
  garment,
  canEdit,
  ownBrands,
  onClose,
  returnFocusRef,
  fallbackFocusRef,
}: GarmentDetailModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const t = useMessages().closet.detail;

  function keepFocusInsideDialog(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== "Tab") return;

    const focusable = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => element.offsetParent !== null);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (!first || !last) return;

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const previousBodyOverflow = document.body.style.overflow;
    const previousRootOverflow = document.documentElement.style.overflow;
    const returnTarget = returnFocusRef.current;
    const fallbackTarget = fallbackFocusRef.current;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    if (!dialog.open) dialog.showModal();

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousRootOverflow;
      if (dialog.open) dialog.close();

      const focusTarget = returnTarget?.isConnected
        ? returnTarget
        : fallbackTarget;
      requestAnimationFrame(() => focusTarget?.focus({ preventScroll: true }));
    };
  }, [fallbackFocusRef, returnFocusRef]);

  return (
    <motion.dialog
      ref={dialogRef}
      className={styles.detailOverlay}
      aria-labelledby="garment-detail-title"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: MOTION.easing.enter }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={keepFocusInsideDialog}
    >
      {/* A round X whose word opens on hover (owner, 2026-10-27), like the site's other icon buttons. */}
      <button className={`${styles.detailClose} ${reveal.reveal}`} type="button" onClick={onClose} aria-label={t.close} autoFocus>
        <span className={reveal.label}>{t.close}</span>
        <CloseIcon />
      </button>
      <GarmentDetailContent garment={garment} canEdit={canEdit} ownBrands={ownBrands} />
    </motion.dialog>
  );
}
