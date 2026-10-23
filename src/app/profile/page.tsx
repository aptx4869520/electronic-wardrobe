import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import Link from "next/link";
import { BackIcon, PencilIcon } from "@/components/icons/action-icons";
import reveal from "@/components/reveal-label/reveal-label.module.css";
import { FriendsPanel } from "@/features/friends/components/friends-panel";
import { friendsPanelProps, getCurrentFriends } from "@/features/friends/current-friends";
import type { Garment } from "@/features/garments/types";
import { HiddenPieces } from "@/features/profile/components/hidden-pieces";
import { ProfileDetailsForm } from "@/features/profile/components/profile-details-form";
import { ProfileGuide } from "@/features/profile/components/profile-guide";
import { PROFILE_SECTIONS, type ProfileSection } from "@/features/profile/sections";
import { ProfileShell } from "@/features/profile/components/profile-shell";
import { createPostgresOutfitCalendarRepository } from "@/features/calendar/repositories/postgres-outfit-calendar-repository";
import { WardrobeDashboard } from "@/features/insights/components/wardrobe-dashboard";
import { createPostgresProfileRepository } from "@/features/profile/repositories/postgres-profile-repository";
import { ImportDemoWardrobe } from "@/features/samples/components/import-demo-wardrobe";
import { isDemoImportEnabled } from "@/features/samples/server/demo-import";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import styles from "@/features/profile/components/profile-shell.module.css";

export const metadata: Metadata = {
  title: "Profile — Electronic Wardrobe",
  description: "Your profile, settings and a guide to the site.",
};

export const instant = false;

interface ProfileRouteProps {
  readonly searchParams: Promise<{ readonly section?: string | string[]; readonly edit?: string | string[] }>;
}

const TITLES: Record<ProfileSection, string> = {
  overview: "Overview",
  settings: "Settings",
  guide: "Guide",
};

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
  const section: ProfileSection = PROFILE_SECTIONS.some((item) => item.id === requested)
    ? requested as ProfileSection
    : "overview";
  const editing = section === "overview" && (Array.isArray(params.edit) ? params.edit[0] : params.edit) === "1";

  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "demo") redirect(`/login?next=${encodeURIComponent(`/profile${section === "overview" ? "" : `?section=${section}`}`)}&reason=session`);
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;

  const session = await getPersonalWorkspaceSession();
  const profile = session.kind === "authenticated"
    ? await createPostgresProfileRepository(runPostgresTransaction, session.context.appUserId).get().catch(() => null)
    : null;
  const { garments, viewer } = wardrobe;
  const friends = await getCurrentFriends();
  const displayName = profile?.displayName ?? viewer.displayName ?? "Wardrobe owner";
  const avatarUrl = profile?.avatarUrl ?? viewer.photoUrl;

  let content;
  if (section === "settings") {
    content = (
      <>
        <h2>Pieces hidden from friends</h2>
        <HiddenPieces
          pieces={garments.filter((garment: Garment) => garment.hiddenFromFriends).map((garment) => ({
            id: garment.id,
            name: garment.name,
            imageUrl: garment.imageUrl,
          }))}
        />
        <h2>Blocked</h2>
        {friends ? (
          <FriendsPanel {...friendsPanelProps(friends, garments)} show={["blocked"]} />
        ) : (
          <p className={styles.muted}>Friends are unavailable right now. Try again in a moment.</p>
        )}
        <h2>Account</h2>
        <div className={styles.accountActions}>
          <p className={styles.muted}>Signed in{viewer.displayName ? ` as ${viewer.displayName}` : ""}.</p>
          <LogoutButton />
          {isDemoImportEnabled() ? <ImportDemoWardrobe /> : null}
        </div>
      </>
    );
  } else if (section === "guide") {
    content = <ProfileGuide />;
  } else if (editing) {
    content = (
      <>
        <ProfileDetailsForm
          displayName={displayName}
          username={profile?.username ?? null}
          bio={profile?.bio ?? null}
          avatarUrl={avatarUrl}
        />
        <Link href="/profile" className={`${styles.iconAction} ${styles.backAction} ${reveal.reveal}`}>
          <BackIcon />
          <span className={`${reveal.label} ${reveal.labelAfter}`}>Back to overview</span>
        </Link>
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
    content = (
      <>
        <div className={styles.overviewIntro}>
          {profile?.bio ? <p className={styles.muted}>{profile.bio}</p> : <p className={styles.muted}>No bio yet.</p>}
          <Link href="/profile?edit=1" className={`${styles.iconAction} ${reveal.reveal}`}>
            <span className={reveal.label}>Edit profile</span>
            <PencilIcon />
          </Link>
        </div>
        <WardrobeDashboard
          garments={garments.map((garment) => ({
            id: garment.id,
            name: garment.name,
            brand: garment.brand,
            category: garment.category,
            color: garment.color,
            purchasePrice: garment.purchasePrice,
            styles: garment.styles,
            imageUrl: garment.imageUrl,
            createdAt: garment.createdAt,
          }))}
          days={wornDays}
        />
      </>
    );
  }

  return (
    <ProfileShell
      section={section}
      title={editing ? "Edit profile" : TITLES[section]}
      displayName={displayName}
      username={profile?.username ?? null}
      avatarUrl={avatarUrl}
      counts={{}}
    >
      {content}
    </ProfileShell>
  );
}
