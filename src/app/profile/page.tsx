import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ChangePasswordButton } from "@/features/auth/components/change-password-button";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { MaskedEmail } from "@/features/profile/components/masked-email";
import { LinkedMethods } from "@/features/profile/components/linked-methods";
import { AvatarPicker } from "@/features/profile/components/avatar-picker";
import { CharacterCard } from "@/features/profile/components/character-card";
import { memberCharacterFor } from "@/features/profile/server/member-character-for";
import { POINT_COST } from "@/features/credits/pricing";
import { createPostgresPointsReader } from "@/features/credits/credit-ledger";
import { memberTier } from "@/features/credits/member-room";
import { readLiveVip } from "@/features/credits/vip-grants";
import { MyReferralCode } from "@/features/referrals/components/my-referral-code";
import { readMyReferrals } from "@/features/referrals/referrals";
import { PASSES } from "@/features/credits/pricing";
import { limitsFor } from "@/features/try-on/services/try-on-service";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import Link from "next/link";
import { BackIcon, PencilIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { FriendsPanel } from "@/features/friends/components/friends-panel";
import { friendsPanelProps, getCurrentFriends } from "@/features/friends/current-friends";
import { AutoAcceptToggle } from "@/features/friends/components/auto-accept-toggle";
import { ResetFriendCode } from "@/features/friends/components/reset-friend-code";
import type { Garment } from "@/features/garments/types";
import { HiddenPieces } from "@/features/profile/components/hidden-pieces";
import { ProfileDetailsForm } from "@/features/profile/components/profile-details-form";
import { ProfileGuide } from "@/features/profile/components/profile-guide";
import { PROFILE_SECTIONS, type ProfileSection } from "@/features/profile/sections";
import { isAdmin } from "@/features/admin/admin-access";
import { MembersList } from "@/features/admin/components/members-list";
import { listMembers } from "@/features/admin/server/list-members";
import { ProfileShell } from "@/features/profile/components/profile-shell";
import { SavedNotice } from "@/features/profile/components/saved-notice";
import { createPostgresOutfitCalendarRepository } from "@/features/calendar/repositories/postgres-outfit-calendar-repository";
import { WardrobeDashboard } from "@/features/insights/components/wardrobe-dashboard";
import { AppearanceSetting, CurrencySetting, LanguageSetting, WeatherPlaceSetting } from "@/features/preferences/components/preference-controls";
import { getMessages } from "@/i18n/server";
import { OutfitPreferencesForm } from "@/features/preferences/components/outfit-preferences-form";
import { NO_PREFERENCES } from "@/features/preferences/outfit-preferences";
import { createPostgresOutfitPreferences } from "@/features/preferences/server/outfit-preferences-repository";
import { InfoTip } from "@/components/info-tip/info-tip";
import { PriceScope } from "@/features/preferences/components/price-format";
import { isPriceCurrency } from "@/features/preferences/money";
import { countryCurrency, createPostgresMemberPreferences } from "@/features/preferences/server/member-preferences";
import { createPostgresProfileRepository } from "@/features/profile/repositories/postgres-profile-repository";
import { ImportDemoWardrobe } from "@/features/samples/components/import-demo-wardrobe";
import { isDemoImportEnabled } from "@/features/samples/server/demo-import";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import styles from "@/features/profile/components/profile-shell.module.css";

export const metadata: Metadata = {
  title: "Profile — Ordrobe",
  description: "Your profile, settings and a guide to the site.",
};

export const instant = false;

interface ProfileRouteProps {
  readonly searchParams: Promise<{
    readonly section?: string | string[];
    readonly edit?: string | string[];
    readonly manage?: string | string[];
    readonly saved?: string | string[];
  }>;
}

function SettingsGroup({ title, hint, children }: { readonly title: string; readonly hint?: string; readonly children: React.ReactNode }) {
  return (
    <section className={styles.settingsGroup} aria-label={title}>
      <h2>{hint ? <InfoTip title={title}>{hint}</InfoTip> : title}</h2>
      <div className={styles.settingsCard}>{children}</div>
    </section>
  );
}

// A setting that opens its own page: its name, what it holds now, and an arrow.
function SettingsRow({ href, label, value }: { readonly href: string; readonly label: string; readonly value: string }) {
  return (
    <Link href={href} className={`${styles.settingsRow} ${styles.settingsLink}`}>
      <span>{label}</span>
      <span className={styles.settingsValue}>
        {value}
        <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
          <path d="M6 3.5L10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </Link>
  );
}

// Sections that moved (ADR 0046), so old links still land: friends and suggestions on /friends,
// the profile form in Overview, privacy and account in Settings.
const MOVED: Record<string, string> = {
  friends: "/friends",
  suggestions: "/friends",
  details: "/profile?edit=1",
  privacy: "/profile?section=settings",
  account: "/profile?section=settings",
};


// /profile[?section=…]: the signed-in member's page (ADR 0031, 0046): a side menu and one section.
export default async function ProfileRoute({ searchParams }: ProfileRouteProps) {
  const params = await searchParams;
  const requested = Array.isArray(params.section) ? params.section[0] : params.section;
  if (requested && MOVED[requested]) redirect(MOVED[requested]);
  const knownSection = PROFILE_SECTIONS.some((item) => item.id === requested) || requested === "members";
  let section: ProfileSection = knownSection ? requested as ProfileSection : "overview";
  const editing = section === "overview" && (Array.isArray(params.edit) ? params.edit[0] : params.edit) === "1";
  // Settings lists one row per setting; a row opens its own page to manage it (2026-10-24).
  const manageParam = Array.isArray(params.manage) ? params.manage[0] : params.manage;
  const managing = section === "settings" && (manageParam === "hidden" || manageParam === "blocked") ? manageParam : null;

  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "demo") redirect(`/login?next=${encodeURIComponent(`/profile${section === "overview" ? "" : `?section=${section}`}`)}&reason=session`);
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;

  const session = await getPersonalWorkspaceSession();
  const profile = session.kind === "authenticated"
    ? await createPostgresProfileRepository(runPostgresTransaction, session.context.appUserId).get().catch(() => null)
    : null;
  const { garments, viewer } = wardrobe;
  // Members is for administrators only (ADR 0097); anyone else asking for it gets the overview.
  const admin = isAdmin(viewer);
  if (section === "members" && !admin) section = "overview";
  const friends = await getCurrentFriends();
  const avatarUrl = profile?.avatarUrl ?? viewer.photoUrl;
  // The member's points under their name on every section (owner, 2026-11-22); nothing when unreadable.
  const points = session.kind !== "authenticated"
    ? null
    : !limitsFor(session.viewer).charge
      ? "unlimited" as const
      : await createPostgresPointsReader(runPostgresTransaction, session.context.workspaceId).balance()
        .then((balance) => balance.total)
        .catch(() => null);
  const tier = session.kind === "authenticated" && points !== null && points !== "unlimited"
    ? await runPostgresTransaction((transaction) => memberTier(transaction, session.context.workspaceId)).catch(() => null)
    : null;
  // VIP given until a date reads the same as the owner's own (ADR 0110).
  const vip = session.kind === "authenticated" && points !== "unlimited"
    ? await runPostgresTransaction((transaction) => readLiveVip(transaction, session.context.workspaceId, new Date())).catch(() => null)
    : null;
  const planName = points === "unlimited" || vip ? "VIP" : tier && tier !== "free" ? PASSES[tier].name : null;
  const referrals = session.kind === "authenticated" && section === "settings"
    ? await readMyReferrals(runPostgresTransaction, session.context.appUserId).catch(() => null)
    : null;
  const linkedMethods = viewer.linkedMethods ?? [];
  // The page's words in the visitor's language (owner, 2026-11-23); the rest of Settings follows later.
  const t = await getMessages();
  const p = t.people.profile;
  const displayName = profile?.displayName ?? viewer.displayName ?? p.fallbackName;
  // The member's currency and weather place (owner, 2026-11-23); unreadable preferences fall back.
  const preferences = session.kind === "authenticated"
    ? await createPostgresMemberPreferences(runPostgresTransaction, session.context.workspaceId).read().catch(() => null)
    : null;
  const currency = isPriceCurrency(preferences?.currency) ? preferences.currency : await countryCurrency();
  // How the member likes to be dressed (owner, 2026-11-23); blank when unreadable.
  const outfitPreferences = session.kind === "authenticated" && section === "settings"
    ? await createPostgresOutfitPreferences(runPostgresTransaction, session.context.workspaceId).read().catch(() => NO_PREFERENCES)
    : NO_PREFERENCES;

  let content;
  const hiddenPieces = garments.filter((garment: Garment) => garment.hiddenFromFriends);
  const backToSettings = (
    <Link href="/profile?section=settings" className={`${styles.iconAction} ${styles.backAction} ${reveal.reveal}`}>
      <BackIcon />
      <span className={`${reveal.label} ${reveal.labelAfter}`}>{p.backToSettings}</span>
    </Link>
  );
  if (managing === "hidden") {
    content = (
      <>
        <p className={styles.muted}>{p.hiddenIntro}</p>
        <HiddenPieces pieces={hiddenPieces.map((garment) => ({ id: garment.id, name: garment.name, imageUrl: garment.imageUrl }))} />
        {backToSettings}
      </>
    );
  } else if (managing === "blocked") {
    content = (
      <>
        {friends ? (
          <FriendsPanel {...friendsPanelProps(friends, garments)} show={["blocked"]} />
        ) : (
          <p className={styles.muted}>{p.friendsUnavailable}</p>
        )}
        {backToSettings}
      </>
    );
  } else if (section === "settings") {
    const blockedCount = friends?.blocked.length;
    content = (
      <div className={styles.settings}>
        {/* Order (owner, 2026-12-12): who you are first; then the codes you hand out (friend code and
            referral sit together); privacy is only about what others cannot see; signing in last. */}
        <SettingsGroup title={p.settings.profile}>
          <div className={styles.settingsRow}>
            <span>{p.settings.picture}</span>
            <AvatarPicker avatarUrl={avatarUrl} initial={displayName.slice(0, 1).toUpperCase()} compact />
          </div>
          <div className={styles.settingsRow}>
            <span>{p.settings.name}</span>
            <span className={styles.settingsValue}>
              {profile?.displayName ?? viewer.displayName ?? p.settings.notSet}
              <Link href="/profile?edit=1" className={`${styles.iconAction} ${styles.settingsIcon} ${reveal.reveal}`} aria-label={p.settings.editName}>
                <span className={reveal.label}>{p.settings.edit}</span>
                <PencilIcon />
              </Link>
            </span>
          </div>
        </SettingsGroup>
        {friends || referrals ? (
          <SettingsGroup title={p.settings.friendsAndInvites}>
            {friends ? (
              <div className={styles.settingsRow}>
                <span>{p.settings.friendCode}</span>
                <ResetFriendCode code={friends.inviteCode} />
              </div>
            ) : null}
            {friends ? (
              <div className={styles.settingsRow}>
                <span className={styles.settingsLabel}><span><InfoTip title={p.settings.addByCode}>{p.settings.addByCodeHint}</InfoTip></span></span>
                <AutoAcceptToggle on={friends.autoAcceptByCode ?? false} />
              </div>
            ) : null}
            {referrals ? (
              <div className={styles.settingsRow}>
                <span className={styles.settingsLabel}><span><InfoTip title={p.referral.label}>{p.referral.hint(referrals.joined)}</InfoTip></span></span>
                <MyReferralCode code={referrals.code} />
              </div>
            ) : null}
          </SettingsGroup>
        ) : null}
        <SettingsGroup title={p.settings.privacy}>
          <SettingsRow
            href="/profile?section=settings&manage=hidden"
            label={p.settings.hiddenFromFriends}
            value={t.people.insights.pieces(hiddenPieces.length)}
          />
          <SettingsRow
            href="/profile?section=settings&manage=blocked"
            label={p.settings.blockedPeople}
            value={blockedCount === undefined ? p.settings.unavailable : p.people(blockedCount)}
          />
        </SettingsGroup>
        <SettingsGroup title={t.settings.preferences}>
          <div className={styles.settingsRow}>
            <span className={styles.settingsLabel}><span><InfoTip title={t.settings.language}>{t.settings.languageHint}</InfoTip></span></span>
            <LanguageSetting />
          </div>
          <div className={styles.settingsRow}>
            <span className={styles.settingsLabel}><span><InfoTip title={t.settings.appearance}>{t.settings.appearanceHint}</InfoTip></span></span>
            <AppearanceSetting />
          </div>
        {session.kind === "authenticated" ? (
          <>
            <div className={styles.settingsRow}>
              <span className={styles.settingsLabel}><span><InfoTip title={t.settings.currency}>{t.settings.currencyHint}</InfoTip></span></span>
              <CurrencySetting currency={currency} chosen={preferences?.currency != null} />
            </div>
            <div className={styles.settingsRow}>
              <span className={styles.settingsLabel}><span><InfoTip title={t.settings.weather}>{t.settings.weatherHint}</InfoTip></span></span>
              <WeatherPlaceSetting place={preferences?.weatherPlace ?? null} />
            </div>
          </>
        ) : null}
        </SettingsGroup>
        {session.kind === "authenticated" ? (
          <SettingsGroup title={t.outfit.title} hint={t.outfit.intro}>
            <OutfitPreferencesForm initial={outfitPreferences} />
          </SettingsGroup>
        ) : null}
        <SettingsGroup title={p.settings.signInSecurity}>
          {/* Who is signed in, the address half hidden behind an eye, and every way into the account
              (owner, 2026-11-22). */}
          <div className={styles.settingsRow}>
            <span>{p.settings.signedInAs}</span>
            <span className={styles.settingsValue}>
              {viewer.email ? <MaskedEmail email={viewer.email} /> : p.settings.unknown}
            </span>
          </div>
          {linkedMethods.length > 0 ? (
            <div className={styles.settingsRow}>
              <span className={styles.settingsLabel}><span><InfoTip title={p.settings.signInMethods}>{p.settings.signInMethodsHint}</InfoTip></span></span>
              <span className={styles.settingsValue}><LinkedMethods methods={linkedMethods} emailName={t.account.login.email} /></span>
            </div>
          ) : null}
          {viewer.linkedMethods?.includes("email") && viewer.email ? (
            <div className={styles.settingsRow}>
              <span>{p.settings.password}</span>
              <ChangePasswordButton email={viewer.email} />
            </div>
          ) : null}
          <div className={styles.settingsRow}>
            <span>{p.settings.signOut}</span>
            <LogoutButton />
          </div>
        </SettingsGroup>
        {isDemoImportEnabled() ? (
          <SettingsGroup title={p.settings.testing}>
            <div className={`${styles.settingsBlock} ${styles.accountActions}`}>
              <ImportDemoWardrobe />
            </div>
          </SettingsGroup>
        ) : null}
      </div>
    );
  } else if (section === "guide") {
    content = <ProfileGuide />;
  } else if (section === "members") {
    const result = await listMembers(viewer);
    content = result.kind === "ok"
      ? <MembersList members={result.members} readAt={result.readAt} />
      : <p className={styles.muted}>{p.membersUnavailable}</p>;
  } else if (editing) {
    content = (
      <>
        <ProfileDetailsForm
          displayName={displayName}
          username={profile?.username ?? null}
          bio={profile?.bio ?? null}
          avatarUrl={avatarUrl}
        />
      </>
    );
  } else {
    // Every day on the calendar; the dashboard counts those up to the member's own today as worn.
    const wornDays = session.kind === "authenticated"
      ? await createPostgresOutfitCalendarRepository(runPostgresTransaction, session.context)
        .listBetween("2000-01-01", "2100-12-31")
        .then((days) => days.map((entry) => ({ day: entry.day, garmentIds: entry.garmentIds })))
        .catch(() => [])
      : [];
    // The saved characters beside the one in use (ADR 0098); nothing when they cannot be read.
    const savedCharacters = session.kind === "authenticated"
      ? await memberCharacterFor(session.context, { charge: limitsFor(session.viewer).charge })?.saved().catch(() => undefined)
      : undefined;
    content = (
      <>
        <div className={styles.overviewIntro}>
          {profile?.bio ? <p className={styles.muted}>{profile.bio}</p> : <p className={styles.muted}>{p.noBio}</p>}
          <Link href="/profile?edit=1" className={`${styles.iconAction} ${reveal.reveal}`}>
            <span className={reveal.label}>{p.editProfile}</span>
            <PencilIcon />
          </Link>
        </div>
        {session.kind === "authenticated" ? (
          <CharacterCard
            characterUrl={profile?.characterUrl ?? null}
            cost={!limitsFor(session.viewer).charge ? null : profile?.freeCharacter ? "free" : POINT_COST.character}
            saved={savedCharacters}
          />
        ) : null}
        <PriceScope currency={currency}>
        <WardrobeDashboard
          // Pieces put away are still owned and count (owner, 2026-11-26); sold or given ones do not.
          garments={[...garments, ...wardrobe.archived.filter((garment) => garment.archive?.reason === "stored")].map((garment) => ({
            id: garment.id,
            name: garment.name,
            brand: garment.brand,
            category: garment.category,
            color: garment.color,
            purchasePrice: garment.purchasePrice,
            styles: garment.styles,
            imageUrl: garment.imageUrl,
            createdAt: garment.createdAt,
            purchasedOn: garment.purchasedOn,
          }))}
          days={wornDays}
        />
        </PriceScope>
      </>
    );
  }

  return (
    <ProfileShell
      section={section}
      title={editing ? p.titles.edit : managing ? p.titles[managing] : p.titles[section]}
      displayName={displayName}
      username={profile?.username ?? null}
      avatarUrl={avatarUrl}
      counts={{}}
      showMembers={admin}
      notice={section === "overview" && !editing && params.saved ? <SavedNotice /> : null}
      points={points}
      planName={planName}
    >
      {content}
    </ProfileShell>
  );
}
