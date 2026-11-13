import catalog from "@/features/try-on/body/body-templates.json";
import { DEFAULT_BODY } from "@/features/try-on/body/body-defaults";
import type { BodySpec } from "@/features/try-on/body/body-model";

export const BODY_TEMPLATE_IDS = ["straight", "upper", "abdomen", "lower"] as const;
export type BodyTemplateId = (typeof BODY_TEMPLATE_IDS)[number];
export type BodyTemplateChoice = "reference" | BodyTemplateId;
export const BODY_MODEL_ASSET = catalog.asset;
export const BODY_TEMPLATE_REVISION: 1 | 2 = catalog.version as 1 | 2;

export function isBodyTemplateId(value: unknown): value is BodyTemplateId {
  return typeof value === "string" && BODY_TEMPLATE_IDS.some((id) => id === value);
}

// Concise display names only; geometry, identifiers and generated catalog remain unchanged.
const LABELS: Record<BodyTemplateId, string> = { straight: "Straight", upper: "Upper", abdomen: "Abdomen", lower: "Lower" };

export const BODY_TEMPLATE_CHOICES = [
  { id: "reference" as const, label: "Original", help: "The original slender reference silhouette." },
  ...BODY_TEMPLATE_IDS.map((id) => ({ id, label: LABELS[id], help: catalog.entries[id].help })),
];

export function bodyForTemplate(id: BodyTemplateChoice): BodySpec {
  if (id === "reference") {
    const { height, shoulders, chest, waist, hips } = DEFAULT_BODY;
    return { height, shoulders, chest, waist, hips };
  }
  return { ...catalog.entries[id].measurements, template: id, ...(BODY_TEMPLATE_REVISION === 2 ? { templateRevision: 2 as const } : {}) };
}
