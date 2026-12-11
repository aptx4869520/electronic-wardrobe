import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { createPostgresWishRepository } from "@/features/wishlist/repositories/postgres-wish-repository";
import { createWishPictures } from "@/features/wishlist/server/wish-cutout";
import { isWishId, wishImageKey } from "@/features/wishlist/server/wish-image";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createReplicateBackgroundRemover } from "@/lib/server/media/replicate-background-remover";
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

// Cutting a picture out may wait for the remover to start (its own budget is 45 s).
export const maxDuration = 60;

// Shows the wish's picture cut out, or its photo again: { show: "cutout" | "photo" } (ADR 0114). Not a
// server action: those run one at a time, so nothing else could be pressed while a picture is cut.
export async function POST(request: Request, { params }: { params: Promise<{ wishId: string }> }) {
  const { wishId } = await params;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  const show = ((await request.json().catch(() => null)) as { show?: unknown } | null)?.show;
  if (!isWishId(wishId) || (show !== "cutout" && show !== "photo")) return new Response(null, { status: 400 });
  const session = await getPersonalWorkspaceSession();
  if (session.kind !== "authenticated") return new Response(null, { status: 401 });
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  try {
    const result = await createWishPictures({
      workspaceId: session.context.workspaceId,
      wishes: createPostgresWishRepository(runPostgresTransaction, session.context),
      store: createSupabaseMediaObjectStore(readSupabaseStorageConfig()),
      remover: token ? createReplicateBackgroundRemover({ token }) : null,
    }).show(wishId, show);
    if (!result.ok) return new Response(null, { status: { "not-found": 404, changed: 409, unavailable: 503 }[result.reason] });
    revalidatePath("/closet");
    return Response.json({ imageUrl: result.imageUrl });
  } catch (error) {
    console.warn("Wish picture could not be switched:", (error as Error)?.name, (error as Error)?.message);
    return new Response(null, { status: 503 });
  }
}
