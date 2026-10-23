// Cloudflare Turnstile in the browser (ADR 0051, addendum). Loaded only when a site key is set, and
// only when a sign-in is about to be exchanged, so visitors who never sign in never load it.
interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  execute(container: HTMLElement): void;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
// Long enough for a visitor who is shown the checkbox to press it.
const SOLVE_TIMEOUT_MS = 60_000;

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile-missing")));
    script.onerror = () => {
      scriptPromise = null;
      script.remove();
      reject(new Error("turnstile-load-failed"));
    };
    document.head.append(script);
  });
  return scriptPromise;
}

export const turnstileSiteKey = () => process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || null;

// One fresh token (they are single-use and last five minutes), or null when Turnstile is not set up
// or could not run; the server decides whether a missing token matters. Most visitors see nothing;
// those Cloudflare is unsure about see a checkbox in `container`.
export async function getTurnstileToken(container: HTMLElement | null): Promise<string | null> {
  const siteKey = turnstileSiteKey();
  if (!siteKey || !container) return null;
  let api: TurnstileApi;
  try {
    api = await loadTurnstile();
  } catch {
    return null;
  }
  return new Promise((resolve) => {
    let widgetId: string | null = null;
    const finish = (token: string | null) => {
      window.clearTimeout(timer);
      if (widgetId) api.remove(widgetId);
      widgetId = null;
      resolve(token);
    };
    const timer = window.setTimeout(() => finish(null), SOLVE_TIMEOUT_MS);
    try {
      widgetId = api.render(container, {
        sitekey: siteKey,
        action: "sign-in",
        execution: "execute",
        appearance: "interaction-only",
        theme: "light",
        callback: (token: string) => finish(token),
        "error-callback": () => finish(null),
        "expired-callback": () => finish(null),
      });
      api.execute(container);
    } catch {
      finish(null);
    }
  });
}
