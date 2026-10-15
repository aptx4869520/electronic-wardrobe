import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  decodeBody,
  decodeLook,
  encodeLook,
  garmentModelUrl,
  lookGarments,
  mannequinUrl,
  MODEL_BODIES,
  MODEL_GARMENTS,
  toggleGarment,
} from "@/features/model-studio/model-garments";

describe("model studio looks", () => {
  it("keeps one garment per slot and lets a dress replace tops and bottoms", () => {
    let look = toggleGarment({}, "garment_white_poplin_shirt");
    look = toggleGarment(look, "garment_graphite_trousers");
    look = toggleGarment(look, "garment_acid_knit");
    expect(look).toEqual({ top: "garment_acid_knit", bottom: "garment_graphite_trousers" });

    look = toggleGarment(look, "garment_column_dress");
    expect(look).toEqual({ dress: "garment_column_dress" });

    look = toggleGarment(look, "garment_ink_denim");
    expect(look).toEqual({ bottom: "garment_ink_denim" });
  });

  it("removes a garment when it is selected again and ignores unknown IDs", () => {
    const look = toggleGarment({}, "garment_mesh_trainers");
    expect(toggleGarment(look, "garment_mesh_trainers")).toEqual({});
    expect(toggleGarment(look, "garment_unknown")).toBe(look);
  });

  it("uses the copy trimmed to the outer garment for tops and dresses worn under it", () => {
    const look = { outer: "garment_black_wool_coat", top: "garment_white_poplin_shirt", bottom: "garment_ink_denim" };
    const [coat, shirt, denim] = lookGarments(look);
    expect(garmentModelUrl("male", shirt, look)).toBe("/models/garments/male/under-black-wool-coat/white-poplin-shirt.glb");
    expect(garmentModelUrl("male", denim, look)).toBe("/models/garments/male/ink-denim.glb");
    expect(garmentModelUrl("male", coat, look)).toBe("/models/garments/male/black-wool-coat.glb");
    expect(garmentModelUrl("male", shirt)).toBe("/models/garments/male/white-poplin-shirt.glb");
  });

  it("round-trips a look through the URL and drops unknown or conflicting IDs", () => {
    const look = decodeLook("garment_slate_blazer,garment_acid_knit,garment_ink_denim");
    expect(decodeLook(encodeLook(look))).toEqual(look);
    expect(decodeLook("garment_column_dress,nope,garment_acid_knit")).toEqual({ top: "garment_acid_knit" });
    expect(decodeLook(null)).toEqual({});
    expect(lookGarments(look).map((garment) => garment.slot)).toEqual(["outer", "top", "bottom"]);
  });

  it("defaults to the female mannequin for unknown body values", () => {
    expect(decodeBody("male")).toBe("male");
    expect(decodeBody("robot")).toBe("female");
  });

  it("has a model file for every garment on every mannequin", () => {
    const publicDir = path.resolve(__dirname, "../../../public");
    for (const { body } of MODEL_BODIES) {
      expect(existsSync(path.join(publicDir, mannequinUrl(body)))).toBe(true);
      for (const garment of MODEL_GARMENTS) {
        expect(existsSync(path.join(publicDir, garmentModelUrl(body, garment))), garment.file).toBe(true);
        for (const outer of MODEL_GARMENTS.filter((candidate) => candidate.slot === "outer")) {
          const url = garmentModelUrl(body, garment, { outer: outer.id });
          expect(existsSync(path.join(publicDir, url)), url).toBe(true);
        }
      }
    }
    expect(MODEL_GARMENTS).toHaveLength(10);
  });
});
