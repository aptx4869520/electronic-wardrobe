// Cloudflare Turnstile in the browser (ADR 0051, addendum). Loaded only when a site key is set, and
// only on the sign-in page.
interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId: string): void;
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

export interface TurnstileWidget {
  // The current token, waiting for one if the visitor has not passed yet (null when Turnstile could
  // not run). Each token works once, so the widget is reset after handing one out.
  take(): Promise<string | null>;
  remove(): void;
}

// The widget on the sign-in page: it checks the visitor as soon as the page opens and renews its
// token before the five minutes run out. Since 2026-11-22 (owner: "需要時才出現") it stays out of
// sight and appears only when Cloudflare asks this visitor for a click; before, it was always shown
// (owner, 2026-10-24). Null when Turnstile is not set up or could not load.
// `signal` stops a mount that is no longer wanted before it draws (a page left, or React's
// development double run), so two widgets never share the box.
export async function mountTurnstile(container: HTMLElement, signal: AbortSignal): Promise<TurnstileWidget | null> {
  const siteKey = turnstileSiteKey();
  if (!siteKey) return null;
  let api: TurnstileApi;
  try {
    api = await loadTurnstile();
  } catch {
    return null;
  }
  if (signal.aborted) return null;
  let token: string | null = null;
  let failed = false;
  let waiters: ((value: string | null) => void)[] = [];
  const settle = (value: string | null) => {
    const ready = waiters;
    waiters = [];
    for (const resolve of ready) resolve(value);
  };
  let widgetId: string;
  try {
    widgetId = api.render(container, {
      sitekey: siteKey,
      action: "sign-in",
      appearance: "interaction-only",
      theme: "light",
      size: "flexible",
      "refresh-expired": "auto",
      callback: (value: string) => {
        token = value;
        failed = false;
        settle(value);
      },
      "error-callback": () => {
        failed = true;
        settle(null);
      },
      "expired-callback": () => {
        token = null;
      },
    });
  } catch {
    return null;
  }
  return {
    take() {
      if (token) {
        const value = token;
        token = null;
        api.reset(widgetId);
        return Promise.resolve(value);
      }
      if (failed) return Promise.resolve(null);
      return new Promise((resolve) => {
        const timer = window.setTimeout(() => resolve(null), SOLVE_TIMEOUT_MS);
        waiters.push((value) => {
          window.clearTimeout(timer);
          if (value) {
            token = null;
            api.reset(widgetId);
          }
          resolve(value);
        });
      });
    },
    remove() {
      api.remove(widgetId);
    },
  };
}
