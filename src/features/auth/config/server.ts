interface FirebaseAdminConfig {
  readonly projectId: string;
  readonly clientEmail: string;
  readonly privateKey: string;
}

export type FirebaseAdminConfigResult =
  | { readonly configured: true; readonly config: FirebaseAdminConfig }
  | { readonly configured: false };

export function getFirebaseAdminConfig(): FirebaseAdminConfigResult {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (!projectId || !clientEmail || !privateKey) {
    return { configured: false };
  }

  return {
    configured: true,
    config: { projectId, clientEmail, privateKey },
  };
}

export function getFirebaseDemoOwnerUid(): string | null {
  return process.env.FIREBASE_DEMO_OWNER_UID || null;
}
