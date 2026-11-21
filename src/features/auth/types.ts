// How the member signed in this time, for Settings → Account. "google-or-github": an account with both,
// where the session does not say which (ADR 0094).
export type SignInMethod = "google" | "github" | "google-or-github" | "password" | "email-link" | "other";

export interface AuthViewer {
  readonly uid: string;
  readonly displayName: string | null;
  readonly photoUrl: string | null;
  readonly email?: string | null;
  // Supabase or the provider has checked the member owns the address.
  readonly emailVerified?: boolean;
  readonly signInMethod?: SignInMethod;
  // Every way into the account ("email", "google", "github"), for Settings → Account.
  readonly linkedMethods?: readonly string[];
}

export type AuthErrorCode =
  | "AUTH_NOT_CONFIGURED"
  | "AUTH_INVALID_TOKEN"
  | "AUTH_RECENT_LOGIN_REQUIRED"
  | "AUTH_UNAVAILABLE"
  | "AUTH_RATE_LIMITED"
  | "AUTH_BOT_CHECK_FAILED"
  | "AUTH_EMAIL_UNVERIFIED";

export interface AuthErrorResponse {
  readonly error: AuthErrorCode;
}
