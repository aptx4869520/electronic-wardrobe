interface FirebaseServerConfig {
  readonly projectId: string;
  readonly clientEmail: string;
  readonly privateKey: string;
  readonly demoOwnerUid: string;
}

export type FirebaseServerConfigResult =
  | { readonly configured: true; readonly config: FirebaseServerConfig }
  | { readonly configured: false };

export function getFirebaseServerConfig(): FirebaseServerConfigResult {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const demoOwnerUid = process.env.FIREBASE_DEMO_OWNER_UID;

  if (!projectId || !clientEmail || !privateKey || !demoOwnerUid) {
    return { configured: false };
  }

  return {
    configured: true,
    config: { projectId, clientEmail, privateKey, demoOwnerUid },
  };
}
