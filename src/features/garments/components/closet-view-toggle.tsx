import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import styles from "@/features/garments/components/closet.module.css";

export type ClosetViewMode = "circle" | "grid";

interface ClosetViewToggleProps {
  readonly value: ClosetViewMode;
  readonly onChange: (value: ClosetViewMode) => void;
}

const modes: readonly ClosetViewMode[] = ["grid", "circle"];
const portalTargetId = "closet-view-toggle-slot";
// A friend's bar has its own place for the switch, since the site header is hidden while visiting.
const visitTargetId = "visit-view-toggle-slot";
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
  const isClient = useSyncExternalStore(subscribeToClient, () => true, () => false);
  const isNarrowViewport = useSyncExternalStore(
    subscribeToNarrowViewport,
    getNarrowViewportSnapshot,
    () => false,
  );
  const portalTarget = isClient ? document.getElementById(visitTargetId) ?? document.getElementById(portalTargetId) : null;
  const control = (
    <div className={styles.viewToggle} role="group" aria-label="Closet view">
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
            <span className={styles.viewToggleLabel}>{mode}</span>
          </button>
        );
      })}
    </div>
  );

  if (isNarrowViewport) return control;
  if (!portalTarget) return null;
  return createPortal(control, portalTarget);
}
