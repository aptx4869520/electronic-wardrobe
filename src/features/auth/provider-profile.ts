// The name and picture a new account starts with (ADR 0094). Only what Google or GitHub vouched for
// is used: each identity's own `identity_data`. Never `user_metadata`, which anyone signing up with an
// email and password may fill in, and which can survive when that unconfirmed account is later taken
// over by its rightful owner's Google or GitHub sign-in.
export interface ProviderIdentity {
  readonly provider: string;
  readonly identity_data?: Readonly<Record<string, unknown>> | null;
}

const TRUSTED_PROVIDERS = ["google", "github"] as const;

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

export function profileFromIdentities(
  identities: readonly ProviderIdentity[] | null | undefined,
): { readonly displayName: string | null; readonly avatarUrl: string | null } {
  for (const provider of TRUSTED_PROVIDERS) {
    const data = identities?.find((identity) => identity.provider === provider)?.identity_data;
    if (!data) continue;
    const displayName = text(data.full_name) ?? text(data.name) ?? text(data.user_name);
    const avatarUrl = text(data.avatar_url) ?? text(data.picture);
    if (displayName || avatarUrl) return { displayName, avatarUrl };
  }
  return { displayName: null, avatarUrl: null };
}
