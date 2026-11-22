import { describe, expect, it } from "vitest";
import { pickLocale } from "@/i18n/locales";

describe("the site's language", () => {
  it("keeps a chosen language", () => {
    expect(pickLocale("en", "zh-TW,zh;q=0.9")).toBe("en");
    expect(pickLocale("zh-TW", "en-US")).toBe("zh-TW");
  });

  it("goes by the browser's first language without a choice", () => {
    expect(pickLocale(undefined, "zh-TW,zh;q=0.9,en;q=0.8")).toBe("zh-TW");
    expect(pickLocale(undefined, "zh-CN")).toBe("zh-TW");
    expect(pickLocale(undefined, "en-US,en;q=0.9")).toBe("en");
    expect(pickLocale(undefined, "ja-JP")).toBe("en");
  });

  it("reads Traditional Chinese when nothing says otherwise", () => {
    expect(pickLocale(undefined, undefined)).toBe("zh-TW");
    expect(pickLocale("fr", "")).toBe("zh-TW");
  });
});
