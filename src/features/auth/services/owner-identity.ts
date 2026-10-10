import { AuthError } from "@/features/auth/auth-error";
import { getFirebaseServerConfig } from "@/features/auth/config/server";

const DEMO_OWNER_ID = "user_cielo";

export function resolveOwnerId(firebaseUid: string): string {
  const result = getFirebaseServerConfig();
  if (!result.configured) {
    throw new AuthError("AUTH_NOT_CONFIGURED");
  }

  if (firebaseUid !== result.config.demoOwnerUid) {
    throw new AuthError("AUTH_ACCOUNT_NOT_LINKED");
  }

  return DEMO_OWNER_ID;
}
