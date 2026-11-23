"use client";

import { GARMENT_STYLES, MAX_STYLE_LENGTH, normalizeStyle, STYLE_LABELS } from "@/features/garments/constants";
import { OwnChoiceSelect, type OwnChoiceSelectProps } from "@/features/garments/components/own-choice-select";
import { useMessages } from "@/i18n/client";

const STYLE_CHOICES = GARMENT_STYLES.map((style) => ({ value: style, label: STYLE_LABELS[style] }));

// One style for a piece (ADR 0048 addendum): a listed one, or the member's own word.
export function StyleSelect(props: Pick<OwnChoiceSelectProps, "value" | "onChange" | "disabled" | "tone" | "className" | "ariaLabel">) {
  const t = useMessages().closet.choice;
  return (
    <OwnChoiceSelect
      {...props}
      choices={STYLE_CHOICES}
      normalize={normalizeStyle}
      maxLength={MAX_STYLE_LENGTH}
      ownLabel={t.ownStyle}
      ownPlaceholder={t.stylePlaceholder}
    />
  );
}
