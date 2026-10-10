import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { AuthError } from "@/features/auth/auth-error";
import { getFirebaseServerConfig } from "@/features/auth/config/server";

export function getFirebaseAdminAuth(): Auth {
  const result = getFirebaseServerConfig();
  if (!result.configured) {
    throw new AuthError("AUTH_NOT_CONFIGURED");
  }

  const app = getApps()[0] ?? initializeApp({
    credential: cert({
      projectId: result.config.projectId,
      clientEmail: result.config.clientEmail,
      privateKey: result.config.privateKey,
    }),
    projectId: result.config.projectId,
  });

  return getAuth(app);
}
