import { describe, expect, it, vi } from "vitest";
import { readEmailConfig, sendEmail } from "@/lib/server/email/resend";

const CONFIG = { apiKey: "re_test", from: "Electronic Wardrobe <no-reply@wardrobe.test>" };
const EMAIL = { to: "member@wardrobe.test", subject: "Payment received", html: "<p>Hi</p>", text: "Hi", idempotencyKey: "payment-receipt/EW1" };

describe("Resend", () => {
  it("reads its settings, and sends nothing without both", () => {
    expect(readEmailConfig({ RESEND_API_KEY: " re_x ", EMAIL_FROM: "A <a@b.test>" })).toEqual({ apiKey: "re_x", from: "A <a@b.test>" });
    expect(readEmailConfig({ RESEND_API_KEY: "re_x" })).toBeNull();
    expect(readEmailConfig({ EMAIL_FROM: "A <a@b.test>" })).toBeNull();
  });

  it("posts the email with the key and an idempotency key, and reads the id", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: "email_1" }), { status: 200 }));
    expect(await sendEmail(EMAIL, CONFIG, fetchImpl as unknown as typeof fetch)).toEqual({ ok: true, id: "email_1" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({ authorization: "Bearer re_test", "idempotency-key": "payment-receipt/EW1" });
    expect(JSON.parse(String(init.body))).toEqual({ from: CONFIG.from, to: ["member@wardrobe.test"], subject: "Payment received", html: "<p>Hi</p>", text: "Hi" });
  });

  it("reports a refusal without throwing", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ message: "The domain is not verified" }), { status: 403 }));
    expect(await sendEmail(EMAIL, CONFIG, fetchImpl as unknown as typeof fetch)).toEqual({ ok: false, status: 403, message: "The domain is not verified" });
  });
});
