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
  readonly vip: MemberVip | null;
  // Whose referral code they signed up with (ADR 0110). The account may be gone; the code stays.
  readonly referredBy: { readonly appUserId: string | null; readonly name: string | null; readonly code: string } | null;
}

// VIP now (ADR 0110), days counted on the server so both renders agree.
export interface MemberVip {
  readonly endsAt: string;
  readonly daysLeft: number;
  readonly totalDays: number;
  readonly feePercent: number;
  readonly monthlyCapNtd: number;
  readonly spentNtd: number;
  readonly note: string;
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
  readonly vip: MemberVip | null;
  readonly referredBy: { readonly name: string | null; readonly code: string } | null;
  // Who signed up with this member's code, newest first.
  readonly referred: readonly { readonly id: string; readonly name: string; readonly joinedAt: string }[];
}

// Newest first, so a fresh sign-up is at the top.
export function joinMembers(
  accounts: readonly AuthAccount[],
  sites: readonly SiteAccount[],
  isUnlimited: (email: string | null) => boolean,
): MemberRow[] {
  const byAuthId = new Map(sites.map((site) => [site.authId, site]));
  const broughtBy = new Map<string, { id: string; name: string; joinedAt: string }[]>();
  for (const account of accounts) {
    const site = byAuthId.get(account.id);
    const referrer = site?.referredBy?.appUserId;
    if (!site || !referrer) continue;
    broughtBy.set(referrer, [...(broughtBy.get(referrer) ?? []), { id: account.id, name: site.displayName, joinedAt: account.createdAt }]);
  }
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
        vip: site?.vip ?? null,
        referredBy: site?.referredBy ? { name: site.referredBy.name, code: site.referredBy.code } : null,
        referred: [...(site ? broughtBy.get(site.appUserId) ?? [] : [])].sort((a, b) => b.joinedAt.localeCompare(a.joinedAt)),
      };
    })
    .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
}

// The members page in two groups (owner, 2026-12-10): VIP first, the soonest to end on top, then everyone
// else, newest first. An unlimited account needs no VIP.
export function groupMembers(members: readonly MemberRow[]): { readonly vip: readonly MemberRow[]; readonly others: readonly MemberRow[] } {
  const isVip = (member: MemberRow) => member.vip !== null && !member.unlimited;
  return {
    vip: members.filter(isVip).sort((a, b) => (a.vip?.endsAt ?? "").localeCompare(b.vip?.endsAt ?? "")),
    others: members.filter((member) => !isVip(member)),
  };
}
