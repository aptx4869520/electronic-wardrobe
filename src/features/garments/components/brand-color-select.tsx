"use client";

import { GARMENT_BRANDS, GARMENT_COLORS, GARMENT_MATERIALS, MAX_SIZE_LENGTH, normalizeBrand, normalizeColor, normalizeMaterial, normalizeSize, sizeChoicesFor, sizeLabel } from "@/features/garments/constants";
import { OwnChoiceSelect, type OwnChoiceSelectProps } from "@/features/garments/components/own-choice-select";
import { useMessages } from "@/i18n/client";

type Props = Pick<OwnChoiceSelectProps, "value" | "onChange" | "disabled" | "tone" | "className" | "ariaLabel">;

const BRAND_CHOICES = GARMENT_BRANDS.map((brand) => ({ value: brand, label: brand }));
const COLOR_CHOICES = GARMENT_COLORS.map((color) => ({ value: color.name, label: color.name, swatch: color.swatch }));
const MATERIAL_CHOICES = GARMENT_MATERIALS.map((material) => ({ value: material, label: material }));

// The piece's brand: a common one from the list, one the member has written in before (`more`, from
// ownBrands), or written in (owner, 2026-10-24; 2026-11-16).
export function BrandSelect({ more = [], ...props }: Props & { readonly more?: readonly string[] }) {
  const t = useMessages().closet.choice;
  return (
    <OwnChoiceSelect
      {...props}
      choices={more.length ? [...BRAND_CHOICES, ...more.map((brand) => ({ value: brand, label: brand }))] : BRAND_CHOICES}
      normalize={normalizeBrand}
      maxLength={120}
      ownLabel={t.anotherBrand}
      ownPlaceholder={t.brandPlaceholder}
    />
  );
}

// The piece's colour: a common one with its square, or written in (owner, 2026-10-24).
export function ColorSelect(props: Props) {
  const t = useMessages().closet.choice;
  return (
    <OwnChoiceSelect
      {...props}
      choices={COLOR_CHOICES}
      normalize={normalizeColor}
      maxLength={120}
      ownLabel={t.anotherColor}
      ownPlaceholder={t.colorPlaceholder}
    />
  );
}

// What the piece is made of: a common material, or written in (owner, 2026-10-27).
export function MaterialSelect(props: Props) {
  const t = useMessages().closet.choice;
  return (
    <OwnChoiceSelect
      {...props}
      choices={MATERIAL_CHOICES}
      normalize={normalizeMaterial}
      maxLength={120}
      ownLabel={t.anotherMaterial}
      ownPlaceholder={t.materialPlaceholder}
    />
  );
}

// The size on the piece's tag (ADR 0091): letters, numbers and F (one size) for clothes, EU sizes for
// shoes, or written in.
export function SizeSelect({ category, ...props }: Props & { readonly category: string }) {
  const t = useMessages().closet.choice;
  const shoes = category === "footwear";
  return (
    <OwnChoiceSelect
      {...props}
      choices={sizeChoicesFor(category).map((size) => ({ value: size, label: sizeLabel(size) }))}
      normalize={(input) => normalizeSize(input, category)}
      maxLength={MAX_SIZE_LENGTH}
      ownLabel={t.anotherSize}
      ownPlaceholder={shoes ? t.shoeSizePlaceholder : t.sizePlaceholder}
    />
  );
}
