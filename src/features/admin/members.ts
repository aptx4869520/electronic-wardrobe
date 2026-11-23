// The members list an administrator sees on Profile (ADR 0097): every Supabase Auth account, joined with
// its Ordrobe account where one exists. Pure, so the joining and order can be tested without Supabase.

// What Supabase Auth says about an account (from the admin API).
export interface AuthAccount {
  readonly id: string;
  readonly email: string | null;
  readonly createdAt: string;
  readonly lastSignInAt: string | null;
  readonly providers: readonly string[];
}

// What Ordrobe's own tables say about it, keyed by the Supabase user id.
export interface SiteAccount {
  readonly authId: string;
  // The Ordrobe account, for writing to them (ADR 0095 addendum).
  readonly appUserId: string;
  readonly displayName: string;
  readonly avatarUrl: string | null;
  readonly pieces: number;
  readonly points: number;
}

export interface MemberRow {
  readonly id: string;
  readonly appUserId: string | null;
  readonly email: string | null;
  readonly displayName: string | null;
  readonly avatarUrl: string | null;
  readonly joinedAt: string;
  readonly lastSignInAt: string | null;
  readonly providers: readonly string[];
  // Null when the account has not opened Ordrobe yet (no closet made).
  readonly pieces: number | null;
  readonly points: number | null;
  readonly unlimited: boolean;
}

// Newest first, so a fresh sign-up is at the top.
export function joinMembers(
  accounts: readonly AuthAccount[],
  sites: readonly SiteAccount[],
  isUnlimited: (email: string | null) => boolean,
): MemberRow[] {
  const byAuthId = new Map(sites.map((site) => [site.authId, site]));
  return accounts
    .map((account) => {
      const site = byAuthId.get(account.id);
      return {
        id: account.id,
        appUserId: site?.appUserId ?? null,
        email: account.email,
        displayName: site?.displayName ?? null,
        avatarUrl: site?.avatarUrl ?? null,
        joinedAt: account.createdAt,
        lastSignInAt: account.lastSignInAt,
        providers: account.providers,
        pieces: site ? site.pieces : null,
        points: site ? site.points : null,
        unlimited: isUnlimited(account.email),
      };
    })
    .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
}
