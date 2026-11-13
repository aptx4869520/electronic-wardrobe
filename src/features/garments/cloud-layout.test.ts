import { describe, expect, it } from "vitest";
import { cloudPoint, cloudRadius, cloudRanks, cloudSize, shellDistance } from "@/features/garments/cloud-layout";

const length = (p: { x: number; y: number; z: number }) => Math.hypot(p.x, p.y, p.z);

describe("closet cloud layout", () => {
  it("puts a piece in the same place every time", () => {
    expect(cloudPoint("garment_a", 3)).toEqual(cloudPoint("garment_a", 3));
    expect(cloudPoint("garment_a", 3)).not.toEqual(cloudPoint("garment_b", 3));
  });

  it("fills from the centre outwards: the first piece sits in the middle, later ones further out", () => {
    expect(shellDistance(0)).toBe(0);
    expect(length(cloudPoint("garment_a", 0))).toBe(0);
    for (let rank = 1; rank < 60; rank += 1) expect(shellDistance(rank)).toBeGreaterThan(shellDistance(rank - 1));
    expect(length(cloudPoint("garment_x", 40))).toBeGreaterThan(length(cloudPoint("garment_y", 2)));
  });

  it("keeps a small wardrobe tight and lets a large one spread, every piece inside the frame", () => {
    expect(cloudRadius(5)).toBeLessThan(cloudRadius(80));
    for (let rank = 0; rank < 80; rank += 1) expect(length(cloudPoint(`garment_${rank}`, rank))).toBeLessThanOrEqual(cloudRadius(80) * 1.2);
  });

  it("ranks the oldest piece first", () => {
    const ranks = cloudRanks([
      { id: "b", createdAt: "2026-11-02T00:00:00Z" },
      { id: "a", createdAt: "2026-11-01T00:00:00Z" },
      { id: "c", createdAt: "2026-11-02T00:00:00Z" },
    ]);
    expect([...ranks.entries()]).toEqual([["a", 0], ["b", 1], ["c", 2]]);
    expect(cloudSize("outerwear")).toBeGreaterThan(cloudSize("footwear"));
  });
});
