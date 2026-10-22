"use client";

import { GARMENT_STYLES, MAX_GARMENT_STYLES, STYLE_LABELS } from "@/features/garments/constants";
import type { GarmentStyle } from "@/features/garments/types";
import styles from "@/features/garments/components/style-picker.module.css";

// Up to three style tags for a piece (ADR 0048), as toggles. Once three are on, the rest wait.
export function StylePicker({ value, onChange, disabled = false, tone = "light" }: {
  readonly value: readonly GarmentStyle[];
  readonly onChange: (next: GarmentStyle[]) => void;
  readonly disabled?: boolean;
  // "dark" on the closet's dark record panel.
  readonly tone?: "light" | "dark";
}) {
  const full = value.length >= MAX_GARMENT_STYLES;
  return (
    <div className={styles.picker} data-tone={tone} role="group" aria-label={`Style, up to ${MAX_GARMENT_STYLES}`}>
      {GARMENT_STYLES.map((style) => {
        const on = value.includes(style);
        return (
          <button
            key={style}
            type="button"
            aria-pressed={on}
            disabled={disabled || (!on && full)}
            onClick={() => onChange(on ? value.filter((item) => item !== style) : [...value, style])}
          >
            {STYLE_LABELS[style]}
          </button>
        );
      })}
    </div>
  );
}
