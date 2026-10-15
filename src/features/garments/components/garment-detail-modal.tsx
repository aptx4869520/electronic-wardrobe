import { motion } from "motion/react";
import { useEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import { GarmentDetailContent } from "@/features/garments/components/garment-detail-content";
import type { Garment } from "@/features/garments/types";
import { MOTION } from "@/lib/config/motion";
import styles from "@/features/garments/components/closet.module.css";

interface GarmentDetailModalProps {
  readonly garment: Garment;
  readonly reducedMotion: boolean;
  readonly canEdit: boolean;
  readonly onClose: () => void;
  readonly returnFocusRef: RefObject<HTMLElement | null>;
  readonly fallbackFocusRef: RefObject<HTMLElement | null>;
}

export function GarmentDetailModal({
  garment,
  reducedMotion,
  canEdit,
  onClose,
  returnFocusRef,
  fallbackFocusRef,
}: GarmentDetailModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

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
      initial={reducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.3, ease: MOTION.easing.enter }}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={keepFocusInsideDialog}
    >
      <button className={styles.detailClose} type="button" onClick={onClose} autoFocus>
        Close
      </button>
      <GarmentDetailContent garment={garment} reducedMotion={reducedMotion} canEdit={canEdit} />
    </motion.dialog>
  );
}
