import { getApp, getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  inMemoryPersistence,
  setPersistence,
  type Auth,
} from "firebase/auth";
import { getFirebaseClientConfig } from "@/features/auth/config/client";

let authPromise: Promise<Auth> | undefined;

export function getFirebaseClientAuth(): Promise<Auth> {
  if (authPromise) return authPromise;

  authPromise = (async () => {
    const result = getFirebaseClientConfig();
    if (!result.configured) {
      throw new Error("AUTH_NOT_CONFIGURED");
    }

    const app = getApps().length ? getApp() : initializeApp(result.config);
    const auth = getAuth(app);
    await setPersistence(auth, inMemoryPersistence);
    return auth;
  })();

  return authPromise;
}
