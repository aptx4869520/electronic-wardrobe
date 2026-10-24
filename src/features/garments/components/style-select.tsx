"use client";

import { GARMENT_STYLES, MAX_STYLE_LENGTH, normalizeStyle, STYLE_LABELS } from "@/features/garments/constants";
import { OwnChoiceSelect, type OwnChoiceSelectProps } from "@/features/garments/components/own-choice-select";

const STYLE_CHOICES = GARMENT_STYLES.map((style) => ({ value: style, label: STYLE_LABELS[style] }));

// One style for a piece (ADR 0048 addendum): a listed one, or the member's own word.
export function StyleSelect(props: Pick<OwnChoiceSelectProps, "value" | "onChange" | "disabled" | "tone" | "className" | "ariaLabel">) {
  return (
    <OwnChoiceSelect
      {...props}
      choices={STYLE_CHOICES}
      normalize={normalizeStyle}
      maxLength={MAX_STYLE_LENGTH}
      ownLabel="Your own"
      ownPlaceholder="Your style, e.g. Y2K"
    />
  );
}
