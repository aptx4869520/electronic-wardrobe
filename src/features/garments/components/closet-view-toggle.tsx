import { useSyncExternalStore } from "react";
import { useVisit } from "@/features/friends/components/visit-frame";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { useMessages } from "@/i18n/client";
import styles from "@/features/garments/components/closet.module.css";

// "list" (ADR 0099) shows every piece written out; grid and cloud show the pieces with a photo.
export type ClosetViewMode = "circle" | "grid" | "list";

interface ClosetViewToggleProps {
  readonly value: ClosetViewMode;
  readonly onChange: (value: ClosetViewMode) => void;
}

const modes: readonly ClosetViewMode[] = ["list", "grid", "circle"];
const portalTargetId = "closet-view-toggle-slot";
const subscribeToClient = () => () => {};
const narrowViewportQuery = "(max-width: 720px)";

function subscribeToNarrowViewport(onStoreChange: () => void) {
  const media = window.matchMedia(narrowViewportQuery);
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

function getNarrowViewportSnapshot() {
  return window.matchMedia(narrowViewportQuery).matches;
}

export function ClosetViewToggle({ value, onChange }: ClosetViewToggleProps) {
  const t = useMessages().closet.viewToggle;
  const isClient = useSyncExternalStore(subscribeToClient, () => true, () => false);
  const isNarrowViewport = useSyncExternalStore(
    subscribeToNarrowViewport,
    getNarrowViewportSnapshot,
    () => false,
  );
  // While visiting a friend the site header is hidden, so the friend's bar holds the switch.
  const visitSlot = useVisit()?.slot ?? null;
  const portalTarget = visitSlot ?? (isClient ? document.getElementById(portalTargetId) : null);
  const control = (
    <div className={styles.viewToggle} role="group" aria-label={t.label}>
      {modes.map((mode) => {
        const isActive = value === mode;

        return (
          <button
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(mode)}
            key={mode}
          >
            {isActive ? (
              <motion.span
                className={styles.viewToggleThumb}
                layoutId="closet-view-thumb"
                transition={{ type: "spring", stiffness: 360, damping: 27, mass: 0.65 }}
                aria-hidden="true"
              />
            ) : null}
            {/* "circle" stays the stored value so older links keep working; it is shown as the cloud (ADR 0073). */}
            <span className={styles.viewToggleLabel}>{mode === "circle" ? t.cloud : mode === "list" ? t.list : t.grid}</span>
          </button>
        );
      })}
    </div>
  );

  if (isNarrowViewport) return control;
  if (!portalTarget) return null;
  return createPortal(control, portalTarget);
}
