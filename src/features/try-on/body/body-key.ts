import { BODY_TEMPLATE_IDS, isBodyTemplateId } from "@/features/try-on/body/body-templates";
import type { BodyMeasurementKey, BodySpec } from "@/features/try-on/body/body-model";
import { BODY_SLIDERS } from "@/features/try-on/body/body-model";
import { BODY_RANGES, DEFAULT_BODY } from "@/features/try-on/body/body-defaults";

// ADR 0059: actual centimetres, independent of height. Chest is part of every cache identity.
export const DEFAULT_BODY_ID = DEFAULT_BODY.id;
const BODY_ID = new RegExp(String.raw`^${DEFAULT_BODY.id}(?:~(\d{3})-(\d{2,3})-(\d{2,3})-(\d{2,3})-(\d{2,3})(?:-t([12])-(${BODY_TEMPLATE_IDS.join("|")}))?)?$`);

export const defaultBodySpec = (): BodySpec => ({
  height: DEFAULT_BODY.height, shoulders: DEFAULT_BODY.shoulders, chest: DEFAULT_BODY.chest,
  waist: DEFAULT_BODY.waist, hips: DEFAULT_BODY.hips,
});
const isDefault = (body: BodySpec) => !body.template && body.height === DEFAULT_BODY.height && BODY_SLIDERS.every((name) => body[name] === DEFAULT_BODY[name]);

// A short person can have a large girth. Bounds describe tested model inputs, not a height-derived body type.
export function rangesAt(_height: number): Record<BodyMeasurementKey, readonly [number, number]> {
  void _height;
  return BODY_RANGES;
}
export function holdBody(body: BodySpec): BodySpec {
  const clamp = (value: number, name: BodyMeasurementKey) => {
    const [lo, hi] = BODY_RANGES[name];
    return Math.round(Math.min(Math.max(Number.isFinite(value) ? value : DEFAULT_BODY[name], lo), hi));
  };
  return { ...(isBodyTemplateId(body.template) ? { template: body.template, ...(body.templateRevision === 2 ? { templateRevision: 2 as const } : {}) } : {}), height: clamp(body.height, "height"), shoulders: clamp(body.shoulders, "shoulders"),
    chest: clamp(body.chest, "chest"), waist: clamp(body.waist, "waist"), hips: clamp(body.hips, "hips") };
}
export function bodyId(body: BodySpec | null | undefined): string {
  if (!body) return DEFAULT_BODY_ID;
  const b = holdBody(body);
  return isDefault(b) ? DEFAULT_BODY_ID : `${DEFAULT_BODY_ID}~${b.height}-${b.shoulders}-${b.chest}-${b.waist}-${b.hips}${b.template ? `-t${b.templateRevision ?? 1}-${b.template}` : ""}`;
}
export function bodyFromId(id: string): BodySpec | null {
  const match = BODY_ID.exec(id);
  if (!match) {
    const prefix = `${DEFAULT_BODY_ID}~`;
    if (!id.startsWith(prefix)) return null;
    const legacy = id.slice(prefix.length).split("-");
    if (legacy.length !== 4 || !legacy.every((n) => /^\d{2,3}$/.test(n))) return null;
    const [height, shoulders, waist, hips] = legacy.map(Number);
    return readBody({ height, shoulders, waist, hips });
  }
  if (!match[1]) return defaultBodySpec();
  const [height, shoulders, chest, waist, hips] = match.slice(1, 6).map(Number);
  return holdBody({ height, shoulders, chest, waist, hips, ...(isBodyTemplateId(match[7]) ? { template: match[7], ...(match[6] === "2" ? { templateRevision: 2 as const } : {}) } : {}) });
}
export function bodyIdOfKey(key: string): string {
  return key.split("|").find((part) => BODY_ID.test(part)) ?? DEFAULT_BODY_ID;
}
export function readBody(value: unknown): BodySpec | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (record.template !== undefined && !isBodyTemplateId(record.template)) return null;
  if (record.templateRevision !== undefined && record.templateRevision !== 1 && record.templateRevision !== 2) return null;
  if (record.templateRevision !== undefined && !isBodyTemplateId(record.template)) return null;
  const numbers = ["height", "shoulders", "waist", "hips"].map((key) => record[key]);
  if (!numbers.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  // Pre-chest bookmarked URLs keep their measurements, with the current neutral chest as fallback.
  if (record.chest !== undefined && (typeof record.chest !== "number" || !Number.isFinite(record.chest))) return null;
  const [height, shoulders, waist, hips] = numbers as number[];
  const chest = record.chest === undefined ? DEFAULT_BODY.chest * height / DEFAULT_BODY.height : record.chest as number;
  return holdBody({ height, shoulders, chest, waist, hips, ...(isBodyTemplateId(record.template) ? { template: record.template, ...(record.templateRevision === 2 ? { templateRevision: 2 as const } : {}) } : {}) });
}
