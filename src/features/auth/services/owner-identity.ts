import { AuthError } from "@/features/auth/auth-error";
import { getFirebaseDemoOwnerUid } from "@/features/auth/config/server";

const DEMO_OWNER_ID = "user_cielo";

export function resolveOwnerId(firebaseUid: string): string {
  const demoOwnerUid = getFirebaseDemoOwnerUid();
  if (!demoOwnerUid) {
    throw new AuthError("AUTH_NOT_CONFIGURED");
  }

  if (firebaseUid !== demoOwnerUid) {
    throw new AuthError("AUTH_ACCOUNT_NOT_LINKED");
  }

  return DEMO_OWNER_ID;
}
