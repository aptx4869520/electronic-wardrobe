import { notFound, redirect } from "next/navigation";
import { resolvePieceLink } from "@/features/garments/server/piece-link";

// Decided per request (the session says where the link leads); nothing to prerender.
export const instant = false;

interface PieceLinkProps {
  readonly params: Promise<{ readonly id: string }>;
}

// /piece/<id>: a shared link to one piece, sent on to wherever the person opening it may see it.
export default async function PieceLinkRoute({ params }: PieceLinkProps) {
  const { id } = await params;
  const target = await resolvePieceLink(id).catch(() => ({ kind: "not-found" as const }));
  if (target.kind === "sign-in") redirect(`/login?next=${encodeURIComponent(`/piece/${id}`)}`);
  if (target.kind === "not-found") notFound();
  redirect(target.href);
}
