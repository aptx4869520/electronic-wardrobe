import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  decodeBody,
  decodeLook,
  encodeLook,
  garmentModelUrl,
  hiddenParts,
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

  it("hides the mannequin's legs under bottoms or a dress and its feet under shoes", () => {
    expect([...hiddenParts({ top: "garment_acid_knit" })]).toEqual([]);
    expect([...hiddenParts({ bottom: "garment_ink_denim", shoes: "garment_square_boots" })])
      .toEqual(["part_legs", "part_feet"]);
    expect([...hiddenParts({ dress: "garment_column_dress" })]).toEqual(["part_legs"]);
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
      }
    }
    expect(MODEL_GARMENTS).toHaveLength(10);
  });

  it("keeps the mannequin parts as separate nodes so covered parts can be hidden", () => {
    const publicDir = path.resolve(__dirname, "../../../public");
    for (const { body } of MODEL_BODIES) {
      const glb = readFileSync(path.join(publicDir, mannequinUrl(body)));
      const json = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString("utf8"));
      const names = (json.nodes as { name?: string }[]).map((node) => node.name).sort();
      expect(names, body).toEqual(["part_feet", "part_head", "part_legs", "part_torso"]);
    }
  });
});
