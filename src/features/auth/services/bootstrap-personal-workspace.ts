import { randomUUID } from "node:crypto";
import { DatabaseDataIntegrityError } from "@/lib/server/database/errors";
import type { SqlTransaction, TransactionRunner } from "@/lib/server/database/transaction";

export interface VerifiedIdentityProfile {
  // Supabase Auth's user id (ADR 0094); Firebase rows were removed with the old test data.
  readonly provider: "supabase";
  readonly providerSubject: string;
  readonly displayName: string | null;
  readonly avatarUrl: string | null;
  // Fetches the name and picture to start a new account with, only when there is no account yet,
  // outside the transaction (it may call Supabase). Overrides displayName and avatarUrl.
  readonly loadProfile?: () => Promise<{ readonly displayName: string | null; readonly avatarUrl: string | null }>;
}

export interface AuthorizedPersonalWorkspaceContext {
  readonly appUserId: string;
  readonly workspaceId: string;
  readonly role: "owner";
}

interface IdentityRow {
  readonly app_user_id: string;
}

interface WorkspaceRow {
  readonly id: string;
  readonly created_by_app_user_id: string;
}

interface MembershipRow {
  readonly app_user_id: string;
  readonly role: string;
  readonly status: string;
}

interface PostgresErrorShape {
  readonly code?: unknown;
  readonly constraint?: unknown;
}

const IDENTITY_UNIQUE_CONSTRAINT = "auth_identities_provider_subject_key";
const MAX_DISPLAY_NAME_CHARACTERS = 120;
const MAX_PROVIDER_SUBJECT_CHARACTERS = 512;
const MAX_AVATAR_URL_CHARACTERS = 2_048;

function createId(prefix: "usr" | "idn" | "wsp"): string {
  return `${prefix}_${randomUUID()}`;
}

// The name an account gets when its sign-in gave none; a later Google or GitHub sign-in may replace it.
export const PLACEHOLDER_DISPLAY_NAME = "Wardrobe owner";

function normalizedDisplayName(value: string | null): string {
  const displayName = value?.trim();
  if (!displayName) return PLACEHOLDER_DISPLAY_NAME;
  return Array.from(displayName).slice(0, MAX_DISPLAY_NAME_CHARACTERS).join("");
}

function normalizedAvatarUrl(value: string | null): string | null {
  const avatarUrl = value?.trim();
  if (!avatarUrl || avatarUrl.length > MAX_AVATAR_URL_CHARACTERS) return null;

  try {
    const url = new URL(avatarUrl);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

// An account made with email and password has no name or picture. When the member later signs in with
// Google or GitHub (Supabase links it to the same account), what that provider gives fills whichever
// is still missing; a name or picture the member chose is never replaced (owner, 2026-11-22).
// Reads the provider's profile only when something is missing. Returns whether anything changed.
export async function fillMissingProfile(
  runTransaction: TransactionRunner,
  appUserId: string,
  loadProfile: () => Promise<{ readonly displayName: string | null; readonly avatarUrl: string | null }>,
): Promise<boolean> {
  const current = await runTransaction((transaction) => transaction.query<{ display_name: string; avatar_url: string | null }>(
    "select display_name, avatar_url from public.app_users where id = $1",
    [appUserId],
  ));
  const row = current.rows[0];
  if (!row) return false;
  const needsName = row.display_name === PLACEHOLDER_DISPLAY_NAME;
  const needsPicture = row.avatar_url === null;
  if (!needsName && !needsPicture) return false;
  const profile = await loadProfile();
  const name = needsName && profile.displayName?.trim() ? normalizedDisplayName(profile.displayName) : null;
  const picture = needsPicture ? normalizedAvatarUrl(profile.avatarUrl) : null;
  if (!name && !picture) return false;
  // The conditions repeat in the update, so a name or picture set meanwhile is kept.
  const result = await runTransaction((transaction) => transaction.query(
    `update public.app_users
        set display_name = case when $2::text is not null and display_name = $4 then $2 else display_name end,
            avatar_url = coalesce(avatar_url, $3),
            updated_at = now()
      where id = $1 and (($2::text is not null and display_name = $4) or ($3::text is not null and avatar_url is null))`,
    [appUserId, name, picture, PLACEHOLDER_DISPLAY_NAME],
  ));
  return (result.rowCount ?? 0) > 0;
}

function isIdentityRace(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const postgresError = error as PostgresErrorShape;
  return postgresError.code === "23505"
    && postgresError.constraint === IDENTITY_UNIQUE_CONSTRAINT;
}

async function readExistingContext(
  transaction: SqlTransaction,
  identity: VerifiedIdentityProfile,
): Promise<AuthorizedPersonalWorkspaceContext | null> {
  const identityResult = await transaction.query<IdentityRow>(
    `select identity.app_user_id
       from public.auth_identities as identity
       join public.app_users as app_user on app_user.id = identity.app_user_id
      where identity.provider = $1 and identity.provider_subject = $2
      for update of app_user`,
    [identity.provider, identity.providerSubject],
  );
  const appUserId = identityResult.rows[0]?.app_user_id;
  if (!appUserId) return null;

  const workspaceResult = await transaction.query<WorkspaceRow>(
    `select id, created_by_app_user_id
       from public.workspaces
      where created_by_app_user_id = $1 and kind = 'personal'
      for update`,
    [appUserId],
  );
  const workspace = workspaceResult.rows[0];
  if (!workspace || workspace.created_by_app_user_id !== appUserId) {
    throw new DatabaseDataIntegrityError();
  }

  const membershipResult = await transaction.query<MembershipRow>(
    `select app_user_id, role, status
       from public.workspace_memberships
      where workspace_id = $1 and app_user_id = $2
      for update`,
    [workspace.id, appUserId],
  );
  const membership = membershipResult.rows[0];
  if (
    !membership
    || membership.app_user_id !== appUserId
    || membership.role !== "owner"
    || membership.status !== "active"
  ) {
    throw new DatabaseDataIntegrityError();
  }

  return { appUserId, workspaceId: workspace.id, role: "owner" };
}

async function createContext(
  transaction: SqlTransaction,
  identity: VerifiedIdentityProfile,
): Promise<AuthorizedPersonalWorkspaceContext> {
  const appUserId = createId("usr");
  const identityId = createId("idn");
  const workspaceId = createId("wsp");

  await transaction.query(
    `insert into public.app_users (id, display_name, avatar_url)
     values ($1, $2, $3)`,
    [appUserId, normalizedDisplayName(identity.displayName), normalizedAvatarUrl(identity.avatarUrl)],
  );
  await transaction.query(
    `insert into public.auth_identities (id, app_user_id, provider, provider_subject)
     values ($1, $2, $3, $4)`,
    [identityId, appUserId, identity.provider, identity.providerSubject],
  );
  await transaction.query(
    `insert into public.workspaces (id, kind, display_name, created_by_app_user_id)
     values ($1, 'personal', 'My Wardrobe', $2)`,
    [workspaceId, appUserId],
  );
  await transaction.query(
    `insert into public.workspace_memberships (workspace_id, app_user_id, role, status)
     values ($1, $2, 'owner', 'active')`,
    [workspaceId, appUserId],
  );

  return { appUserId, workspaceId, role: "owner" };
}

export function bootstrapPersonalWorkspace(
  runTransaction: TransactionRunner,
  identity: VerifiedIdentityProfile,
): Promise<AuthorizedPersonalWorkspaceContext> {
  return bootstrapPersonalWorkspaceReporting(runTransaction, identity).then(({ context }) => context);
}

// The same, also telling whether this call created the account (a new member gets sample pieces,
// ADR 0044). Exactly one call creates it; a racing call reads the created one and reports false.
export async function bootstrapPersonalWorkspaceReporting(
  runTransaction: TransactionRunner,
  identity: VerifiedIdentityProfile,
): Promise<{ readonly context: AuthorizedPersonalWorkspaceContext; readonly created: boolean }> {
  const providerSubjectLength = Array.from(identity.providerSubject).length;
  if (!identity.providerSubject.trim() || providerSubjectLength > MAX_PROVIDER_SUBJECT_CHARACTERS) {
    throw new DatabaseDataIntegrityError("Verified identity subject is invalid");
  }

  let profiled = identity;
  if (identity.loadProfile) {
    const existing = await runTransaction((transaction) => readExistingContext(transaction, identity));
    if (existing) return { context: existing, created: false };
    profiled = { ...identity, ...(await identity.loadProfile()) };
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await runTransaction(async (transaction) => {
        const existing = await readExistingContext(transaction, profiled);
        if (existing) return { context: existing, created: false };
        return { context: await createContext(transaction, profiled), created: true };
      });
    } catch (error) {
      if (attempt === 0 && isIdentityRace(error)) continue;
      throw error;
    }
  }

  throw new DatabaseDataIntegrityError("Identity bootstrap retry was exhausted");
}
