import { describe, expect, it } from "vitest";
import { cleanWish } from "@/features/wishlist/repositories/postgres-wish-repository";
import { RepositoryValidationError } from "@/lib/errors/repository-error";

describe("a wish as written (ADR 0099)", () => {
  it("tidies text, keeps a price and a web link, and empties blanks", () => {
    expect(cleanWish({ name: "  Loafers ", category: "footwear", brand: "", price: "3200", url: "https://shop.example/loafers", note: " " }))
      .toEqual({ name: "Loafers", category: "footwear", brand: null, price: 3200, url: "https://shop.example/loafers", note: null });
  });
  it("refuses a nameless wish, an unknown category, a broken price and a link that is not a web page", () => {
    expect(() => cleanWish({ name: " " })).toThrow(RepositoryValidationError);
    expect(() => cleanWish({ name: "Hat", category: "hats" })).toThrow(RepositoryValidationError);
    expect(() => cleanWish({ name: "Hat", price: "12.5" })).toThrow(RepositoryValidationError);
    expect(() => cleanWish({ name: "Hat", url: "javascript:alert(1)" })).toThrow(RepositoryValidationError);
  });
});
