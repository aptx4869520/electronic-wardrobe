import { describe, expect, it } from "vitest";
import { countCollections, collectionCode, collectionSearchText, keptCollection, parseCollection, readCollection } from "@/features/garments/collection";

const read = (text: string) => {
  const found = parseCollection(text, 2026);
  return found ? keptCollection(found) : null;
};

describe("parseCollection", () => {
  it.each([
    ["SS26", "2026-SS"], ["26SS", "2026-SS"], ["26ss", "2026-SS"], ["S/S 2026", "2026-SS"], ["２６ＳＳ", "2026-SS"],
    ["21AW", "2021-AW"], ["fw21", "2021-AW"], ["F/W '21", "2021-AW"], ["2005 AW", "2005-AW"], ["AW 2025/26", "2025-AW"], ["2025-26秋冬", "2025-AW"],
    ["Autumn/Winter 1998", "1998-AW"], ["98AW", "1998-AW"], ["Pre-Fall 2022", "2022-PF"], ["pf19", "2019-PF"],
    ["cruise 24", "2024-RE"], ["Resort 2024", "2024-RE"], ["2026 春夏", "2026-SS"],
  ])("reads %s", (text, kept) => expect(read(text)).toBe(kept));

  it.each(["", "SS", "26", "spring", "SS45", "SS1950", "dress 26", "SS26 jacket"])("refuses %s", (text) => expect(read(text)).toBeNull());
});

describe("a kept collection", () => {
  it("is written season first", () => {
    expect(collectionCode({ year: 2005, kind: "AW" })).toBe("AW05");
    expect(readCollection("2005-AW")).toEqual({ year: 2005, kind: "AW" });
    expect(readCollection("AW05")).toBeNull();
  });
  it("is found by either order", () => expect(collectionSearchText("2026-SS")).toBe("SS26 26SS 2026"));
});

describe("countCollections", () => {
  it("lists the collections newest first, with the years missing between them", () => {
    const pieces = ["2021-AW", "2026-SS", "2026-AW", null, "2021-AW", "nonsense", undefined].map((collection) => ({ collection }));
    expect(countCollections(pieces).map(({ kept, count, yearsApart }) => [kept, count, yearsApart]))
      .toEqual([["2026-AW", 1, 0], ["2026-SS", 1, 0], ["2021-AW", 2, 4]]);
  });
});
