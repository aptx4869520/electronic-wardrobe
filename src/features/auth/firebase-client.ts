import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from "firebase/app-check";
import {
  getAuth,
  inMemoryPersistence,
  setPersistence,
  type Auth,
} from "firebase/auth";
import { getFirebaseClientConfig } from "@/features/auth/config/client";

let authPromise: Promise<Auth> | undefined;
let appCheck: AppCheck | null = null;

// App Check (ADR 0051), when a reCAPTCHA Enterprise site key is set: reCAPTCHA scores the visitor in
// the background (no puzzle) and Firebase issues a token the server can check. On localhost the
// debug provider stands in; its token is printed in the console once, to register in Firebase.
function startAppCheck(app: FirebaseApp) {
  const siteKey = process.env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY;
  if (!siteKey || appCheck) return;
  if (["localhost", "127.0.0.1"].includes(window.location.hostname)) {
    (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      process.env.NEXT_PUBLIC_APP_CHECK_DEBUG_TOKEN || true;
  }
  appCheck = initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(siteKey),
    isTokenAutoRefreshEnabled: true,
  });
}

// The current App Check token for the sign-in exchange, or null when App Check is not set up or the
// token could not be had (the server decides whether that matters).
export async function getAppCheckToken(): Promise<string | null> {
  if (!appCheck) return null;
  try {
    return (await getToken(appCheck)).token;
  } catch {
    return null;
  }
}

export function getFirebaseClientAuth(): Promise<Auth> {
  if (authPromise) return authPromise;

  authPromise = (async () => {
    const result = getFirebaseClientConfig();
    if (!result.configured) {
      throw new Error("AUTH_NOT_CONFIGURED");
    }

    const app = getApps().length ? getApp() : initializeApp(result.config);
    startAppCheck(app);
    const auth = getAuth(app);
    await setPersistence(auth, inMemoryPersistence);
    return auth;
  })();

  return authPromise;
}
