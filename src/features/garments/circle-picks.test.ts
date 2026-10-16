import { describe, expect, it } from "vitest";
import { circlePicks, countLooks } from "@/features/garments/circle-picks";
import type { Garment } from "@/features/garments/types";

const garment = (id: string, day: number): Garment => ({
  id,
  ownerId: "owner",
  name: id,
  category: "tops",
  imageUrl: `/${id}.png`,
  createdAt: `2026-10-${String(day).padStart(2, "0")}T00:00:00.000Z`,
  updatedAt: `2026-10-${String(day).padStart(2, "0")}T00:00:00.000Z`,
});

describe("closet circle picks", () => {
  const wardrobe = Array.from({ length: 6 }, (_, index) => garment(`g${index}`, index + 1));

  it("shows everything while it fits", () => {
    expect(circlePicks(wardrobe, new Map(), {}, 10)).toBe(wardrobe);
  });

  it("keeps the most worn and opened pieces, newest first on ties, in their usual order", () => {
    const looks = countLooks([{ garmentIds: ["g0", "g1"] }, { garmentIds: ["g0", "g0"] }]);
    expect(looks.get("g0")).toBe(2);
    // g0: 4, g1: 2, g2: 3 opens; the last slot goes to the newest of the rest (g5).
    const picks = circlePicks(wardrobe, looks, { g2: 3 }, 4);
    expect(picks.map((item) => item.id)).toEqual(["g0", "g1", "g2", "g5"]);
  });
});
