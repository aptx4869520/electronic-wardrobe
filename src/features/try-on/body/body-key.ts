import type { BodySpec } from "@/features/try-on/body/body-model";
import { BODY_RANGES, DEFAULT_BODY } from "@/features/try-on/body/body-defaults";

// A body as the try-on names it (ADR 0054): the mannequin's id, and for any other body its height,
// shoulders, waist and hips in whole centimetres, as in "anny-neutral-1~160-39-66-92". The default body is
// the mannequin's id alone, so pictures made before the sliders are still its own.

export const DEFAULT_BODY_ID = DEFAULT_BODY.id;
const BODY_ID = new RegExp(`^${DEFAULT_BODY.id}(?:~(\\d{3})-(\\d{2,3})-(\\d{2,3})-(\\d{2,3}))?$`);

export const defaultBodySpec = (): BodySpec => ({
  height: DEFAULT_BODY.height, shoulders: DEFAULT_BODY.shoulders, waist: DEFAULT_BODY.waist, hips: DEFAULT_BODY.hips,
});

const isDefault = (body: BodySpec) =>
  body.height === DEFAULT_BODY.height && body.shoulders === DEFAULT_BODY.shoulders && body.waist === DEFAULT_BODY.waist && body.hips === DEFAULT_BODY.hips;

// What each slider offers at a height, in whole centimetres: the girths' ranges are at 175 cm and
// scale with the body.
export function rangesAt(height: number): Record<keyof BodySpec, readonly [number, number]> {
  const scale = height / DEFAULT_BODY.height;
  const at = (name: "shoulders" | "waist" | "hips") => [Math.ceil(BODY_RANGES[name][0] * scale), Math.floor(BODY_RANGES[name][1] * scale)] as const;
  return { height: BODY_RANGES.height, shoulders: at("shoulders"), waist: at("waist"), hips: at("hips") };
}

// A body held to the sliders' ranges, in whole centimetres.
export function holdBody(body: BodySpec): BodySpec {
  const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);
  const clamp = (value: number, [lo, hi]: readonly [number, number]) => Math.round(Math.min(Math.max(value, lo), hi));
  const height = clamp(finite(body.height, DEFAULT_BODY.height), BODY_RANGES.height);
  const ranges = rangesAt(height);
  const hold = (name: "shoulders" | "waist" | "hips") => clamp(finite(body[name], DEFAULT_BODY[name]), ranges[name]);
  return { height, shoulders: hold("shoulders"), waist: hold("waist"), hips: hold("hips") };
}

export function bodyId(body: BodySpec | null | undefined): string {
  if (!body) return DEFAULT_BODY_ID;
  const held = holdBody(body);
  return isDefault(held) ? DEFAULT_BODY_ID : `${DEFAULT_BODY_ID}~${held.height}-${held.shoulders}-${held.waist}-${held.hips}`;
}

// The body a body id names; null for an id that is not one.
export function bodyFromId(id: string): BodySpec | null {
  const match = BODY_ID.exec(id);
  if (!match) return null;
  if (!match[1]) return defaultBodySpec();
  const [height, shoulders, waist, hips] = match.slice(1).map(Number);
  return { height, shoulders, waist, hips };
}

// The body id inside a try-on key ("back4|layers2|<body id>|pieces"); the default for keys made before
// bodies were named.
export function bodyIdOfKey(key: string): string {
  return key.split("|").find((part) => BODY_ID.test(part)) ?? DEFAULT_BODY_ID;
}

// A body as the browser sends it (the page's address): any shape, held to the ranges; null when it is
// not a body at all.
export function readBody(value: unknown): BodySpec | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const numbers = ["height", "shoulders", "waist", "hips"].map((key) => record[key]);
  if (!numbers.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const [height, shoulders, waist, hips] = numbers as number[];
  return holdBody({ height, shoulders, waist, hips });
}
