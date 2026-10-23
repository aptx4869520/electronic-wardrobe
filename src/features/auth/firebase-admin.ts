import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAppCheck, type AppCheck } from "firebase-admin/app-check";
import { getAuth, type Auth } from "firebase-admin/auth";
import { AuthError } from "@/features/auth/auth-error";
import { getFirebaseAdminConfig } from "@/features/auth/config/server";

function getFirebaseAdminApp(): App {
  const result = getFirebaseAdminConfig();
  if (!result.configured) {
    throw new AuthError("AUTH_NOT_CONFIGURED");
  }

  return getApps()[0] ?? initializeApp({
    credential: cert({
      projectId: result.config.projectId,
      clientEmail: result.config.clientEmail,
      privateKey: result.config.privateKey,
    }),
    projectId: result.config.projectId,
  });
}

export function getFirebaseAdminAuth(): Auth {
  return getAuth(getFirebaseAdminApp());
}

export function getFirebaseAdminAppCheck(): AppCheck {
  return getAppCheck(getFirebaseAdminApp());
}
