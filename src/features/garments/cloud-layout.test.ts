import { describe, expect, it } from "vitest";
import { cloudPoint, cloudRadius, cloudSize } from "@/features/garments/cloud-layout";

describe("closet cloud layout", () => {
  const ids = Array.from({ length: 120 }, (_, index) => `garment_${index}`);

  it("puts a piece in the same place every time", () => {
    expect(cloudPoint("garment_a", 4)).toEqual(cloudPoint("garment_a", 4));
    expect(cloudPoint("garment_a", 4)).not.toEqual(cloudPoint("garment_b", 4));
  });

  it("keeps every piece inside the cloud and spreads them around the centre", () => {
    const radius = cloudRadius(ids.length);
    const points = ids.map((id) => cloudPoint(id, radius));
    for (const p of points) {
      expect((p.x / 1.25) ** 2 + (p.y / 0.9) ** 2 + p.z ** 2).toBeLessThanOrEqual(radius ** 2 + 1e-9);
    }
    const mean = (pick: (p: { x: number; y: number; z: number }) => number) => points.reduce((sum, p) => sum + pick(p), 0) / points.length;
    expect(Math.abs(mean((p) => p.x))).toBeLessThan(radius * 0.25);
    expect(Math.abs(mean((p) => p.y))).toBeLessThan(radius * 0.25);
    expect(Math.abs(mean((p) => p.z))).toBeLessThan(radius * 0.25);
  });

  it("grows with the wardrobe and sizes pieces by kind", () => {
    expect(cloudRadius(80)).toBeGreaterThan(cloudRadius(10));
    expect(cloudRadius(0)).toBe(cloudRadius(4));
    expect(cloudSize("outerwear")).toBeGreaterThan(cloudSize("footwear"));
  });
});
