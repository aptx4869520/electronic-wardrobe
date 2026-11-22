import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { isWishId, wishImageKey } from "@/features/wishlist/server/wish-image";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";

// A wish's picture, for the member whose wish it is: the key is under their own workspace, so no
// one else's picture can be reached. The address carries a version, so the browser keeps the answer.
export async function GET(_request: Request, { params }: { params: Promise<{ wishId: string }> }) {
  const { wishId } = await params;
  if (!isWishId(wishId)) return new Response(null, { status: 404 });
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return new Response(null, { status: 401 });
  const store = createSupabaseMediaObjectStore(readSupabaseStorageConfig());
  const key = wishImageKey(session.context.workspaceId, wishId);
  try {
    if (!(await store.stat(key))) return new Response(null, { status: 404 });
    const bytes = await store.read(key);
    return new Response(bytes as BodyInit, {
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=31536000, immutable" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
