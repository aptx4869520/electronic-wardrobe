export interface AuthViewer {
  readonly uid: string;
  readonly displayName: string | null;
  readonly photoUrl: string | null;
}

export type AuthErrorCode =
  | "AUTH_NOT_CONFIGURED"
  | "AUTH_INVALID_TOKEN"
  | "AUTH_RECENT_LOGIN_REQUIRED"
  | "AUTH_UNAVAILABLE";

export interface AuthErrorResponse {
  readonly error: AuthErrorCode;
}
