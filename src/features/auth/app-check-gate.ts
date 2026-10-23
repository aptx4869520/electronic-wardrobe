// Firebase App Check at the sign-in exchange (ADR 0051): the browser sends a token showing it is the
// real site (reCAPTCHA Enterprise scores it in the background), and the server checks it.
// APP_CHECK_MODE: "off" (default) skips it, "monitor" checks and only logs failures, "enforce"
// turns a missing or invalid token away. Go to "enforce" only after "monitor" shows real visitors pass.
export type AppCheckMode = "off" | "monitor" | "enforce";

export const APP_CHECK_HEADER = "x-firebase-appcheck";
const MAX_TOKEN_LENGTH = 4_096;

export function appCheckMode(environment: Readonly<Record<string, string | undefined>> = process.env): AppCheckMode {
  const value = environment.APP_CHECK_MODE?.trim();
  return value === "monitor" || value === "enforce" ? value : "off";
}

// True when the sign-in may go on.
export async function passesAppCheck(
  token: string | null,
  mode: AppCheckMode,
  verify: (token: string) => Promise<unknown>,
): Promise<boolean> {
  if (mode === "off") return true;
  let problem: string | null = null;
  if (!token || token.length > MAX_TOKEN_LENGTH) {
    problem = "missing";
  } else {
    try {
      await verify(token);
    } catch (error) {
      problem = `invalid (${(error as { code?: string })?.code ?? (error as Error)?.name})`;
    }
  }
  if (!problem) return true;
  console.warn(`App Check ${problem} at sign-in${mode === "enforce" ? "; turned away" : ""}`);
  return mode !== "enforce";
}
