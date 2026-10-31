// How the member signed in this time (Firebase's sign_in_provider), for Settings → Account.
export type SignInMethod = "google" | "github" | "password" | "email-link" | "other";

export interface AuthViewer {
  readonly uid: string;
  readonly displayName: string | null;
  readonly photoUrl: string | null;
  readonly email?: string | null;
  // Firebase has checked the member owns the address (a Google account, or a link they followed).
  readonly emailVerified?: boolean;
  readonly signInMethod?: SignInMethod;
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
