import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { isAppUserId } from "@/features/profile/server/avatar";
import { characterObjectKey } from "@/features/profile/services/member-character";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";

// A member's pixel character (ADR 0092), for signed-in members only, like their picture. The address
// carries a version, so the browser keeps the answer.
export async function GET(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (!isAppUserId(userId)) return new Response(null, { status: 404 });
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return new Response(null, { status: 401 });
  const store = createSupabaseMediaObjectStore(readSupabaseStorageConfig());
  const key = characterObjectKey(userId);
  try {
    if (!(await store.stat(key))) return new Response(null, { status: 404 });
    const bytes = await store.read(key);
    return new Response(bytes as BodyInit, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
