import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";

import { DEFAULT_BODY_ID } from "@/features/try-on/body/body-key";
import { parseBodyModel, type BodyModel } from "@/features/try-on/body/body-model";
import { bodyMannequinsFrom } from "@/features/try-on/server/draw-body-mannequin";

// The sliders' model as the server reads it: the file the browser downloads too, bundled with the
// /model route's functions (next.config.ts).
const MODEL_FILE = path.join(process.cwd(), "public", "body", `${DEFAULT_BODY_ID}.bin`);

let model: Promise<BodyModel> | null = null;
function bodyModel(): Promise<BodyModel> {
  model ??= readFile(MODEL_FILE).then((file) => parseBodyModel(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)));
  return model;
}

export const bodyMannequin = bodyMannequinsFrom(bodyModel);
