import { describe, expect, it } from "vitest";
import { cloudPoint, cloudRadius, cloudRanks, cloudSize, cloudSpacing, shellDistance } from "@/features/garments/cloud-layout";

const length = (p: { x: number; y: number; z: number }) => Math.hypot(p.x, p.y, p.z);

describe("closet cloud layout", () => {
  it("puts a piece in the same place every time", () => {
    expect(cloudPoint("garment_a", 3)).toEqual(cloudPoint("garment_a", 3));
    expect(cloudPoint("garment_a", 3)).not.toEqual(cloudPoint("garment_b", 3));
  });

  it("fills from near the centre outwards, later pieces further out", () => {
    // No piece sits on the centre the cloud turns about, or it would only spin in place.
    expect(shellDistance(0)).toBeGreaterThan(0);
    expect(length(cloudPoint("garment_a", 0))).toBeGreaterThan(1);
    for (let rank = 1; rank < 60; rank += 1) expect(shellDistance(rank)).toBeGreaterThan(shellDistance(rank - 1));
    expect(length(cloudPoint("garment_x", 40))).toBeGreaterThan(length(cloudPoint("garment_y", 2)));
  });

  it("keeps a small wardrobe tight and lets a large one spread, every piece inside the frame", () => {
    expect(cloudRadius(5)).toBeLessThan(cloudRadius(80));
    for (let rank = 0; rank < 80; rank += 1) expect(length(cloudPoint(`garment_${rank}`, rank, 80))).toBeLessThanOrEqual(cloudRadius(80) * 1.2);
  });

  it("spreads a small wardrobe out more, easing to the full density", () => {
    expect(cloudSpacing(5)).toBeGreaterThan(cloudSpacing(20));
    expect(cloudSpacing(20)).toBeGreaterThan(cloudSpacing(40));
    expect(cloudSpacing(40)).toBe(cloudSpacing(120));
  });

  it("keeps neighbouring pieces apart instead of letting them clump", () => {
    // 20 pieces: no two closer than about one piece's size (scene units; a coat is about 1.15 tall).
    const points = Array.from({ length: 20 }, (_, rank) => cloudPoint(`garment_${rank}`, rank, 20));
    let nearest = Infinity;
    for (let a = 0; a < points.length; a += 1) {
      for (let b = a + 1; b < points.length; b += 1) {
        nearest = Math.min(nearest, Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y, points[a].z - points[b].z));
      }
    }
    expect(nearest).toBeGreaterThan(1.1);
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
