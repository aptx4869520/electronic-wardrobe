import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { isAppUserId } from "@/features/profile/server/avatar";
import { savedCharacterKey } from "@/features/profile/services/member-character";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";

// One of a member's saved characters (ADR 0098), for that member only: friends see just the one in use,
// at /api/character/<user>. The address carries a version, so the browser keeps the answer.
export async function GET(_request: Request, { params }: { params: Promise<{ userId: string; characterId: string }> }) {
  const { userId, characterId } = await params;
  if (!isAppUserId(userId) || !/^chr_[0-9a-f-]{36}$/.test(characterId)) return new Response(null, { status: 404 });
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return new Response(null, { status: 401 });
  if (session.context.appUserId !== userId) return new Response(null, { status: 404 });
  const store = createSupabaseMediaObjectStore(readSupabaseStorageConfig());
  const key = savedCharacterKey(userId, characterId);
  try {
    if (!(await store.stat(key))) return new Response(null, { status: 404 });
    const bytes = await store.read(key);
    return new Response(bytes as BodyInit, {
      headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=31536000, immutable" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
