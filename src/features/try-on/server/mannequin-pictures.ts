import { DEFAULT_BODY_ID } from "@/features/try-on/body/body-key";
import { MANNEQUIN, type MannequinProfile } from "@/features/try-on/layering/mannequin";
import { MANNEQUIN_BACK_JPEG_BASE64 } from "@/features/try-on/server/mannequin-back-image";
import {
  LOWER_BODY_MASK_PNG_BASE64,
  MANNEQUIN_CLASSIC_JPEG_BASE64,
  MANNEQUIN_JPEG_BASE64,
  MANNEQUIN_NECK_ROW,
  UPPER_BODY_MASK_PNG_BASE64,
} from "@/features/try-on/server/mannequin-image";

// The mannequin of one body (ADR 0054): everything the try-on starts from and reads. The default body's
// is generated (ADR 0053); any other the sliders make is drawn by body-mannequin.ts.
export interface BodyMannequin {
  readonly id: string;
  readonly profile: MannequinProfile;
  // The picture on the light studio floor (laid-on looks), from behind (the back view), and on the
  // classic try-on's darker backdrop.
  readonly front: Uint8Array;
  readonly back: Uint8Array;
  readonly classic: Uint8Array;
  // The classic try-on's regions, and the row above which its head is put back.
  readonly upperMask: Uint8Array;
  readonly lowerMask: Uint8Array;
  readonly neckRow: number;
}

// Finds a body's mannequin by its id (body-key.ts).
export type MannequinSource = (bodyId: string) => Promise<BodyMannequin>;

const fromBase64 = (value: string) => new Uint8Array(Buffer.from(value, "base64"));

export const DEFAULT_MANNEQUIN: BodyMannequin = {
  id: DEFAULT_BODY_ID,
  profile: MANNEQUIN,
  front: fromBase64(MANNEQUIN_JPEG_BASE64),
  back: fromBase64(MANNEQUIN_BACK_JPEG_BASE64),
  classic: fromBase64(MANNEQUIN_CLASSIC_JPEG_BASE64),
  upperMask: fromBase64(UPPER_BODY_MASK_PNG_BASE64),
  lowerMask: fromBase64(LOWER_BODY_MASK_PNG_BASE64),
  neckRow: MANNEQUIN_NECK_ROW,
};

// The default body only, where the sliders' model is not at hand (tests).
export const defaultMannequinOnly: MannequinSource = async (id) => {
  if (id !== DEFAULT_BODY_ID) throw new Error("Only the default body here");
  return DEFAULT_MANNEQUIN;
};
