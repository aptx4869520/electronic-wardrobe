import { motion, useReducedMotion } from "motion/react";
import styles from "@/features/garments/components/closet.module.css";

export type ClosetViewMode = "circle" | "grid";

interface ClosetViewToggleProps {
  readonly value: ClosetViewMode;
  readonly onChange: (value: ClosetViewMode) => void;
}

const modes: readonly ClosetViewMode[] = ["circle", "grid"];

export function ClosetViewToggle({ value, onChange }: ClosetViewToggleProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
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
                transition={prefersReducedMotion
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 360, damping: 27, mass: 0.65 }}
                aria-hidden="true"
              />
            ) : null}
            <span className={styles.viewToggleLabel}>{mode}</span>
          </button>
        );
      })}
    </div>
  );
}
