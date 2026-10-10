interface FirebaseClientConfig {
  readonly apiKey: string;
  readonly authDomain: string;
  readonly projectId: string;
  readonly appId: string;
}

export type FirebaseClientConfigResult =
  | { readonly configured: true; readonly config: FirebaseClientConfig }
  | { readonly configured: false };

export function getFirebaseClientConfig(): FirebaseClientConfigResult {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const appId = process.env.NEXT_PUBLIC_FIREBASE_APP_ID;

  if (!apiKey || !authDomain || !projectId || !appId) {
    return { configured: false };
  }

  return {
    configured: true,
    config: { apiKey, authDomain, projectId, appId },
  };
}
