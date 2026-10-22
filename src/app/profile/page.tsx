import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/features/auth/components/logout-button";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { FriendsPanel } from "@/features/friends/components/friends-panel";
import { getCurrentFriends } from "@/features/friends/current-friends";
import type { Garment } from "@/features/garments/types";
import { HiddenPieces } from "@/features/profile/components/hidden-pieces";
import { ProfileDetailsForm } from "@/features/profile/components/profile-details-form";
import { ProfileGuide } from "@/features/profile/components/profile-guide";
import { PROFILE_SECTIONS, type ProfileSection } from "@/features/profile/sections";
import { ProfileOverview } from "@/features/profile/components/profile-page";
import { ProfileShell } from "@/features/profile/components/profile-shell";
import { createPostgresProfileRepository } from "@/features/profile/repositories/postgres-profile-repository";
import { ImportDemoWardrobe } from "@/features/samples/components/import-demo-wardrobe";
import { isDemoImportEnabled } from "@/features/samples/server/demo-import";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import styles from "@/features/profile/components/profile-shell.module.css";

export const metadata: Metadata = {
  title: "Profile — Electronic Wardrobe",
  description: "Your profile, friends and settings.",
};

export const instant = false;

interface ProfileRouteProps {
  readonly searchParams: Promise<{ readonly section?: string | string[] }>;
}

const TITLES: Record<ProfileSection, string> = {
  overview: "Overview",
  details: "Profile",
  friends: "Friends",
  suggestions: "Looks friends suggested",
  privacy: "Privacy",
  guide: "Guide",
  account: "Account",
};

// /profile[?section=…]: the signed-in member's page (ADR 0031), a side menu and one section.
export default async function ProfileRoute({ searchParams }: ProfileRouteProps) {
  const asked = (await searchParams).section;
  const requested = Array.isArray(asked) ? asked[0] : asked;
  const section: ProfileSection = PROFILE_SECTIONS.some((item) => item.id === requested)
    ? requested as ProfileSection
    : "overview";

  const wardrobe = await getCurrentWardrobe();
  if (wardrobe.kind === "demo") redirect(`/login?next=${encodeURIComponent(`/profile${section === "overview" ? "" : `?section=${section}`}`)}&reason=session`);
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;

  const session = await getPersonalWorkspaceSession();
  const profile = session.kind === "authenticated"
    ? await createPostgresProfileRepository(runPostgresTransaction, session.context.appUserId).get().catch(() => null)
    : null;
  const { garments, outfits, viewer } = wardrobe;
  const friends = await getCurrentFriends();
  const garmentById = new Map(garments.map((garment) => [garment.id, garment]));
  const displayName = profile?.displayName ?? viewer.displayName ?? "Wardrobe owner";
  const avatarUrl = profile?.avatarUrl ?? viewer.photoUrl;

  const friendsPanel = friends ? {
    ...friends,
    // Suggested looks are made of the member's own pieces; show them with their pictures.
    suggestions: friends.suggestions.map((suggestion) => ({
      id: suggestion.id,
      fromName: suggestion.fromName,
      name: suggestion.name,
      note: suggestion.note,
      pieces: suggestion.garmentIds.flatMap((id) => {
        const garment = garmentById.get(id);
        return garment ? [{ id, name: garment.name, imageUrl: garment.imageUrl }] : [];
      }),
    })),
  } : null;
  const unavailable = <p className={styles.muted}>Friends are unavailable right now. Try again in a moment.</p>;

  let content;
  if (section === "details") {
    content = (
      <ProfileDetailsForm
        displayName={displayName}
        username={profile?.username ?? null}
        bio={profile?.bio ?? null}
        avatarUrl={avatarUrl}
      />
    );
  } else if (section === "friends") {
    content = friendsPanel ? <FriendsPanel {...friendsPanel} show={["invite", "requests", "friends", "outgoing"]} /> : unavailable;
  } else if (section === "suggestions") {
    content = friendsPanel ? <FriendsPanel {...friendsPanel} show={["suggestions", "sent"]} /> : unavailable;
  } else if (section === "privacy") {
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
        {friendsPanel ? <FriendsPanel {...friendsPanel} show={["blocked"]} /> : unavailable}
      </>
    );
  } else if (section === "guide") {
    content = <ProfileGuide />;
  } else if (section === "account") {
    content = (
      <div className={styles.accountActions}>
        <p className={styles.muted}>Signed in with Google{viewer.displayName ? ` as ${viewer.displayName}` : ""}.</p>
        <LogoutButton />
        {isDemoImportEnabled() ? <ImportDemoWardrobe /> : null}
      </div>
    );
  } else {
    content = (
      <>
        {profile?.bio ? <p className={styles.muted}>{profile.bio}</p> : null}
        <ProfileOverview
          garmentCount={garments.length}
          categoryCount={new Set(garments.map((garment) => garment.category)).size}
          outfits={outfits.map((outfit) => ({
            outfit,
            garments: outfit.garmentIds
              .map((garmentId) => garmentById.get(garmentId))
              .filter((garment): garment is Garment => Boolean(garment)),
          }))}
        />
      </>
    );
  }

  return (
    <ProfileShell
      section={section}
      title={TITLES[section]}
      displayName={displayName}
      username={profile?.username ?? null}
      avatarUrl={avatarUrl}
      counts={{
        friends: friends?.incoming.length ?? 0,
        suggestions: friends?.suggestions.length ?? 0,
      }}
    >
      {content}
    </ProfileShell>
  );
}
