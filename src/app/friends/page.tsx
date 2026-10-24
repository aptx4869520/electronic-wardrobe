import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { FriendTabs, type FriendView } from "@/features/friends/components/friend-tabs";
import { FriendsHub, FriendsList } from "@/features/friends/components/friends-hub";
import { friendsPanelProps, getCurrentFriends } from "@/features/friends/current-friends";
import { getCurrentWardrobe } from "@/features/wardrobe/current-wardrobe";
import { getFriendWardrobe } from "@/features/friends/friend-wardrobe";
import { ClosetPage } from "@/features/garments/components/closet-page";
import { LookShowcase } from "@/features/model-studio/components/look-showcase";
import { OutfitBuilder } from "@/features/outfits/components/outfit-builder";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";
import { SavedPiecesProvider } from "@/features/wishlist/components/saved-pieces-context";
import { getWishlist, savedAmong } from "@/features/wishlist/server/wishlist";
import styles from "@/features/friends/components/friend-tabs.module.css";

export const metadata: Metadata = {
  title: "Friends — Electronic Wardrobe",
  description: "Your friends, the looks you send each other, and the wardrobes they share with you.",
};

export const instant = false;

interface FriendClosetProps {
  readonly searchParams: Promise<{
    readonly user?: string | string[];
    readonly view?: string | string[];
    readonly list?: string | string[];
  }>;
}

const VIEWS: readonly FriendView[] = ["closet", "looks", "suggest"];

// /friends: friends, requests and suggested looks (ADR 0046), a few of each.
// /friends?list=friends|inbox: the whole list of friends, or of what waits and what was sent.
// /friends?user=<id>[&view=looks|suggest]: a friend's wardrobe, read-only (ADR 0023), their saved
// looks, and composing a look to send them (ADR 0030).
export default async function FriendClosetRoute({ searchParams }: FriendClosetProps) {
  const params = await searchParams;
  const userId = Array.isArray(params.user) ? params.user[0] : params.user;
  const asked = Array.isArray(params.view) ? params.view[0] : params.view;
  const view: FriendView = VIEWS.includes(asked as FriendView) ? asked as FriendView : "closet";
  if (!userId) {
    // No friend chosen: the friends page itself.
    const wardrobe = await getCurrentWardrobe();
    if (wardrobe.kind === "demo") redirect(`/login?next=${encodeURIComponent("/friends")}&reason=session`);
    if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason={wardrobe.reason} />;
    const list = Array.isArray(params.list) ? params.list[0] : params.list;
    if (list === "friends" || list === "inbox") {
      const friends = await getCurrentFriends();
      return <FriendsList list={list} panel={friends ? friendsPanelProps(friends, wardrobe.garments) : null} />;
    }
    const [friends, wishlist] = await Promise.all([getCurrentFriends(), getWishlist()]);
    return <FriendsHub panel={friends ? friendsPanelProps(friends, wardrobe.garments) : null} wishlist={wishlist ?? []} />;
  }
  const wardrobe = await getFriendWardrobe(userId);
  if (wardrobe.kind === "sign-in-required") {
    const back = `/friends?user=${userId}${view === "closet" ? "" : `&view=${view}`}`;
    redirect(`/login?next=${encodeURIComponent(back)}`);
  }
  if (wardrobe.kind === "not-found") notFound();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason="unavailable" />;

  const friend = {
    userId,
    name: wardrobe.ownerName,
    avatarUrl: wardrobe.ownerAvatarUrl,
    bio: wardrobe.ownerBio,
    iShare: wardrobe.iShare,
    pieces: wardrobe.garments.length,
    looks: wardrobe.looks.length,
  };
  const tabs = <FriendTabs friend={friend} current={view} />;
  if (view === "looks") {
    return (
      <>
        {tabs}
        <div className={styles.fill}>
          <LookShowcase
            mode="friend"
            garments={wardrobe.garments}
            looks={wardrobe.looks}
            pictures={wardrobe.pictures}
            basePath={`/friends?user=${encodeURIComponent(userId)}&view=looks&`}
          />
        </div>
      </>
    );
  }
  if (view === "suggest") {
    return (
      <>
        {tabs}
        <div className={styles.fill}>
          <OutfitBuilder
            mode="friend"
            friend={{ userId, name: wardrobe.ownerName }}
            workspace={{ ownerId: wardrobe.ownerId, garments: wardrobe.garments, savedLooks: wardrobe.looks }}
          />
        </div>
      </>
    );
  }
  const saved = await savedAmong(wardrobe.garments.map((garment) => garment.id));
  return (
    <>
      {tabs}
      <SavedPiecesProvider initial={saved}>
        <ClosetPage garments={wardrobe.garments} looks={wardrobe.looks} mode="friend" ownerName={wardrobe.ownerName} />
      </SavedPiecesProvider>
    </>
  );
}
