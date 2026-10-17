import { describe, expect, it } from "vitest";
import { visibleToFriends } from "@/features/friends/visible-to-friends";
import type { Garment } from "@/features/garments/types";
import type { Outfit } from "@/features/outfits/types";

const garment = (id: string, hiddenFromFriends = false): Garment => ({
  id,
  ownerId: "w",
  name: id,
  category: "tops",
  imageUrl: `/${id}.webp`,
  hiddenFromFriends,
  createdAt: "2026-10-17T00:00:00.000Z",
  updatedAt: "2026-10-17T00:00:00.000Z",
});
const look = (id: string, garmentIds: string[]): Outfit => ({
  id,
  ownerId: "w",
  name: id,
  garmentIds,
  createdAt: "2026-10-17T00:00:00.000Z",
  updatedAt: "2026-10-17T00:00:00.000Z",
});

describe("what friends see", () => {
  it("leaves out hidden pieces, looks that include one, and empty looks", () => {
    const seen = visibleToFriends(
      [garment("shirt"), garment("secret", true), garment("jeans")],
      [look("open", ["shirt", "jeans"]), look("private", ["shirt", "secret"]), look("empty", [])],
    );
    expect(seen.garments.map((item) => item.id)).toEqual(["shirt", "jeans"]);
    expect(seen.looks.map((item) => item.id)).toEqual(["open"]);
  });
});
