import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getFriendWardrobe } from "@/features/friends/friend-wardrobe";
import { ClosetPage } from "@/features/garments/components/closet-page";
import { WardrobeUnavailable } from "@/features/wardrobe/components/wardrobe-unavailable";

export const metadata: Metadata = {
  title: "Friend's wardrobe — Electronic Wardrobe",
  description: "A wardrobe a friend shares with you.",
};

export const instant = false;

interface FriendClosetProps {
  readonly searchParams: Promise<{ readonly user?: string | string[] }>;
}

// /friends?user=<id>: a friend's wardrobe, read-only (ADR 0023).
export default async function FriendClosetRoute({ searchParams }: FriendClosetProps) {
  const params = await searchParams;
  const userId = Array.isArray(params.user) ? params.user[0] : params.user;
  if (!userId) notFound();
  const wardrobe = await getFriendWardrobe(userId);
  if (wardrobe.kind === "sign-in-required") {
    redirect(`/login?next=${encodeURIComponent(`/friends?user=${userId}`)}`);
  }
  if (wardrobe.kind === "not-found") notFound();
  if (wardrobe.kind === "unavailable") return <WardrobeUnavailable reason="unavailable" />;
  return <ClosetPage garments={wardrobe.garments} mode="friend" ownerName={wardrobe.ownerName} />;
}
