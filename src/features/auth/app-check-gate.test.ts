import { describe, expect, it, vi } from "vitest";
import { appCheckMode, passesAppCheck } from "@/features/auth/app-check-gate";

describe("appCheckMode", () => {
  it("is off unless monitor or enforce is set", () => {
    expect(appCheckMode({})).toBe("off");
    expect(appCheckMode({ APP_CHECK_MODE: "yes" })).toBe("off");
    expect(appCheckMode({ APP_CHECK_MODE: "monitor" })).toBe("monitor");
    expect(appCheckMode({ APP_CHECK_MODE: " enforce " })).toBe("enforce");
  });
});

describe("passesAppCheck", () => {
  const valid = async () => ({});
  const invalid = async () => {
    throw Object.assign(new Error("bad"), { code: "app-check/invalid-argument" });
  };

  it("does not check when off", async () => {
    const verify = vi.fn(valid);
    expect(await passesAppCheck(null, "off", verify)).toBe(true);
    expect(verify).not.toHaveBeenCalled();
  });

  it("only logs a missing or invalid token when monitoring", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await passesAppCheck(null, "monitor", valid)).toBe(true);
    expect(await passesAppCheck("token", "monitor", invalid)).toBe(true);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it("turns away a missing or invalid token when enforcing, and lets a valid one through", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await passesAppCheck(null, "enforce", valid)).toBe(false);
    expect(await passesAppCheck("token", "enforce", invalid)).toBe(false);
    expect(await passesAppCheck("token", "enforce", valid)).toBe(true);
    warn.mockRestore();
  });
});
