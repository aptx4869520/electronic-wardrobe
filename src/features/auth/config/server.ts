interface FirebaseAdminConfig {
  readonly projectId: string;
  readonly clientEmail: string;
  readonly privateKey: string;
}

export type FirebaseAdminConfigResult =
  | { readonly configured: true; readonly config: FirebaseAdminConfig }
  | { readonly configured: false };

// Hosting dashboards store the service-account key in different shapes: with the JSON's
// surrounding quotes, with literal "\n" sequences, or with Windows line endings. Normalize all of
// them to a PEM block so a copy-paste detail cannot take sign-in down.
export function normalizePrivateKey(value: string | undefined): string | undefined {
  let key = value?.trim();
  if (!key) return undefined;
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\r\\n|\\n/g, "\n").replace(/\r\n/g, "\n").trim();
}

export function getFirebaseAdminConfig(): FirebaseAdminConfigResult {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY);

  if (!projectId || !clientEmail || !privateKey) {
    return { configured: false };
  }

  return {
    configured: true,
    config: { projectId, clientEmail, privateKey },
  };
}
