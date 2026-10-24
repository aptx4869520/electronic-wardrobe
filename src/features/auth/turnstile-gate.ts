// Cloudflare Turnstile at the sign-in exchange (ADR 0051, addendum): the browser solves Turnstile
// (in the background for most visitors) and sends its token with the exchange; the server asks
// Cloudflare whether it is real. TURNSTILE_MODE: "off" (default) skips it, "monitor" checks and only
// logs failures, "enforce" turns a missing or rejected token away. Go to "enforce" only after
// "monitor" shows real visitors pass.
export type TurnstileMode = "off" | "monitor" | "enforce";

export const TURNSTILE_HEADER = "x-turnstile-token";
const SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const MAX_TOKEN_LENGTH = 2_048;
const VERIFY_TIMEOUT_MS = 10_000;

export function turnstileMode(environment: Readonly<Record<string, string | undefined>> = process.env): TurnstileMode {
  const value = environment.TURNSTILE_MODE?.trim();
  return value === "monitor" || value === "enforce" ? value : "off";
}

export type TurnstileVerdict = "passed" | "rejected" | "unreachable";

// Asks Cloudflare about one token. "unreachable" means Cloudflare could not answer.
export async function verifyTurnstileToken(
  token: string,
  secret: string,
  remoteIp: string | null,
  fetcher: typeof fetch = fetch,
): Promise<{ readonly verdict: TurnstileVerdict; readonly codes: readonly string[] }> {
  try {
    const response = await fetcher(SITEVERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret, response: token, ...(remoteIp ? { remoteip: remoteIp } : {}) }),
      signal: AbortSignal.timeout(VERIFY_TIMEOUT_MS),
    });
    if (!response.ok) return { verdict: "unreachable", codes: [`http-${response.status}`] };
    const body = await response.json() as { success?: boolean; "error-codes"?: string[] };
    return { verdict: body.success ? "passed" : "rejected", codes: body["error-codes"] ?? [] };
  } catch (error) {
    return { verdict: "unreachable", codes: [(error as Error)?.name ?? "error"] };
  }
}

// True when the sign-in may go on. When Cloudflare cannot answer, it does (the sign-up limit still
// applies): a Cloudflare outage should not lock members out.
export async function passesTurnstile(
  token: string | null,
  mode: TurnstileMode,
  verify: (token: string) => Promise<{ readonly verdict: TurnstileVerdict; readonly codes: readonly string[] }>,
): Promise<boolean> {
  if (mode === "off") return true;
  let problem: string | null = null;
  if (!token || token.length > MAX_TOKEN_LENGTH) {
    problem = "missing";
  } else {
    const { verdict, codes } = await verify(token);
    if (verdict === "unreachable") {
      console.warn(`Turnstile unreachable at sign-in (${codes.join(", ")}); let through`);
      return true;
    }
    if (verdict === "rejected") problem = `rejected (${codes.join(", ") || "no code"})`;
  }
  if (!problem) {
    // While monitoring, passes are logged too, so the logs show Turnstile working before enforcing.
    if (mode === "monitor") console.info("Turnstile passed at sign-in");
    return true;
  }
  console.warn(`Turnstile ${problem} at sign-in${mode === "enforce" ? "; turned away" : ""}`);
  return mode !== "enforce";
}
