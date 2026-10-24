import { describe, expect, it, vi } from "vitest";
import { passesTurnstile, turnstileMode, verifyTurnstileToken } from "@/features/auth/turnstile-gate";

describe("turnstileMode", () => {
  it("is off unless monitor or enforce is set", () => {
    expect(turnstileMode({})).toBe("off");
    expect(turnstileMode({ TURNSTILE_MODE: "on" })).toBe("off");
    expect(turnstileMode({ TURNSTILE_MODE: "monitor" })).toBe("monitor");
    expect(turnstileMode({ TURNSTILE_MODE: " enforce " })).toBe("enforce");
  });
});

describe("verifyTurnstileToken", () => {
  const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(JSON.stringify(body), { status }));

  it("sends the secret, token and address, and reads the verdict", async () => {
    const fetcher = reply({ success: true });
    expect(await verifyTurnstileToken("tok", "sec", "203.0.113.5", fetcher as never)).toEqual({ verdict: "passed", codes: [] });
    const [, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ secret: "sec", response: "tok", remoteip: "203.0.113.5" });
  });

  it("reports a rejected token with Cloudflare's codes", async () => {
    const result = await verifyTurnstileToken("tok", "sec", null, reply({ success: false, "error-codes": ["timeout-or-duplicate"] }) as never);
    expect(result).toEqual({ verdict: "rejected", codes: ["timeout-or-duplicate"] });
  });

  it("calls a failed request or an error answer unreachable", async () => {
    expect((await verifyTurnstileToken("tok", "sec", null, reply({}, 500) as never)).verdict).toBe("unreachable");
    const failing = vi.fn(async () => {
      throw new TypeError("network");
    });
    expect((await verifyTurnstileToken("tok", "sec", null, failing as never)).verdict).toBe("unreachable");
  });
});

describe("passesTurnstile", () => {
  const passed = async () => ({ verdict: "passed" as const, codes: [] });
  const rejected = async () => ({ verdict: "rejected" as const, codes: ["invalid-input-response"] });
  const unreachable = async () => ({ verdict: "unreachable" as const, codes: ["TimeoutError"] });

  it("does not check when off", async () => {
    const verify = vi.fn(passed);
    expect(await passesTurnstile(null, "off", verify)).toBe(true);
    expect(verify).not.toHaveBeenCalled();
  });

  it("logs a pass while monitoring, so the logs show it working", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    expect(await passesTurnstile("tok", "monitor", passed)).toBe(true);
    expect(info).toHaveBeenCalledWith("Turnstile passed at sign-in");
    info.mockRestore();
  });

  it("only logs a missing or rejected token when monitoring", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await passesTurnstile(null, "monitor", passed)).toBe(true);
    expect(await passesTurnstile("tok", "monitor", rejected)).toBe(true);
    expect(warn).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it("turns away a missing or rejected token when enforcing, but not when Cloudflare cannot answer", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await passesTurnstile(null, "enforce", passed)).toBe(false);
    expect(await passesTurnstile("tok", "enforce", rejected)).toBe(false);
    expect(await passesTurnstile("tok", "enforce", unreachable)).toBe(true);
    expect(await passesTurnstile("tok", "enforce", passed)).toBe(true);
    warn.mockRestore();
  });
});
