"use client";

import { GARMENT_STYLES, MAX_STYLE_LENGTH, normalizeStyle } from "@/features/garments/constants";
import { OwnChoiceSelect, type OwnChoiceSelectProps } from "@/features/garments/components/own-choice-select";
import { useMessages } from "@/i18n/client";
import { garmentWords } from "@/features/garments/garment-words";


// One style for a piece (ADR 0048 addendum): a listed one, or the member's own word.
export function StyleSelect(props: Pick<OwnChoiceSelectProps, "value" | "onChange" | "disabled" | "tone" | "className" | "ariaLabel">) {
  const t = useMessages().closet.choice;
  const g = garmentWords(useMessages().garment);
  return (
    <OwnChoiceSelect
      {...props}
      choices={GARMENT_STYLES.map((style) => ({ value: style, label: g.style(style) }))}
      normalize={normalizeStyle}
      maxLength={MAX_STYLE_LENGTH}
      ownLabel={t.ownStyle}
      ownPlaceholder={t.stylePlaceholder}
    />
  );
}
