import { describe, expect, it } from "vitest";
import { describeLinkedMethods, linkedMethodKeys, maskEmail } from "@/features/profile/masked-email";

describe("maskEmail", () => {
  it("keeps the first two characters and the domain", () => {
    expect(maskEmail("someone@gmail.com")).toBe("so••••@gmail.com");
  });

  it("does not give away how long the name is", () => {
    expect(maskEmail("abc@x.test")).toBe("ab••••@x.test");
    expect(maskEmail("abcdefghijk@x.test")).toBe("ab••••@x.test");
  });

  it("keeps one character of a very short name", () => {
    expect(maskEmail("ab@x.test")).toBe("a••••@x.test");
    expect(maskEmail("a@x.test")).toBe("a••••@x.test");
  });

  it("hides anything that is not an address", () => {
    expect(maskEmail("not-an-address")).toBe("••••");
    expect(maskEmail("@x.test")).toBe("••••");
  });
});

describe("describeLinkedMethods", () => {
  it("lists the ways in, in a steady order", () => {
    expect(describeLinkedMethods(["github", "email", "google"])).toBe("Email · Google · GitHub");
    expect(describeLinkedMethods(["github"])).toBe("GitHub");
  });

  it("says nothing when no way in is known", () => {
    expect(describeLinkedMethods([])).toBeNull();
    expect(describeLinkedMethods(["phone"])).toBeNull();
    expect(linkedMethodKeys(["phone", "github", "email"])).toEqual(["email", "github"]);
  });
});
