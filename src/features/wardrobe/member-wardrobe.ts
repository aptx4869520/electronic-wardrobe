import type {
  CurrentMemberGarment,
  CurrentMemberGarmentRepository,
} from "@/features/garments/repositories/current-member-garment-repository";
import type { Garment } from "@/features/garments/types";
import type {
  CurrentMemberOutfit,
  CurrentMemberOutfitRepository,
} from "@/features/outfits/repositories/current-member-outfit-repository";
import type { Outfit } from "@/features/outfits/types";

// Shown until a garment has a ready front image.
export const GARMENT_IMAGE_PLACEHOLDER = "/garment-placeholder.svg";

// A piece written down without a photo (owner, 2026-11-22), or one whose photo is not ready yet.
// It lives in the closet's list and detail, but not where a picture is the point (the cloud, try-on).
export function garmentHasPhoto(garment: { readonly imageUrl: string }): boolean {
  return garment.imageUrl !== GARMENT_IMAGE_PLACEHOLDER;
}

// The whole wardrobe is loaded at once while members own only a few dozen pieces. This cap
// keeps one request bounded; paging in the UI replaces it before wardrobes grow past it.
export const MEMBER_WARDROBE_MAX_ITEMS = 500;
const PAGE_LIMIT = 100;

export interface GarmentImageUrls {
  readonly front: string;
  readonly back?: string;
  readonly frontDepth?: string;
  readonly backDepth?: string;
}

export interface MemberWardrobe {
  // The pieces in the wardrobe: what can be worn, picked, packed and counted.
  readonly garments: readonly Garment[];
  // The archive (owner, 2026-11-26): only for showing old looks and the archive list.
  readonly archived: readonly Garment[];
  readonly outfits: readonly Outfit[];
}

interface Page<Item> {
  readonly items: readonly Item[];
  readonly nextCursor: string | null;
}

async function collectPages<Item>(
  listPage: (options: { limit: number; after?: string }) => Promise<Page<Item>>,
): Promise<Item[]> {
  const items: Item[] = [];
  let after: string | undefined;
  do {
    const page = await listPage({ limit: PAGE_LIMIT, after });
    items.push(...page.items);
    after = page.nextCursor ?? undefined;
  } while (after && items.length < MEMBER_WARDROBE_MAX_ITEMS);
  return items.slice(0, MEMBER_WARDROBE_MAX_ITEMS);
}

// `ownerId` on the UI types labels the workspace the record came from; authorization never
// relies on it (the repositories are already bound to the member's workspace).
export function toGarmentView(
  garment: CurrentMemberGarment,
  ownerId: string,
  images: GarmentImageUrls | undefined,
): Garment {
  return {
    id: garment.id,
    ownerId,
    name: garment.name,
    brand: garment.brand ?? undefined,
    category: garment.category,
    subcategory: garment.subcategory ?? undefined,
    color: garment.color ?? undefined,
    material: garment.material ?? undefined,
    size: garment.size ?? undefined,
    season: garment.season ?? undefined,
    collection: garment.collection ?? undefined,
    styleNumber: garment.styleNumber ?? undefined,
    notes: garment.notes ?? undefined,
    purchasePrice: garment.purchasePrice ?? undefined,
    purchasedOn: garment.purchasedOn ?? undefined,
    styles: garment.styles,
    measurements: garment.measurements ?? undefined,
    imageUrl: images?.front ?? GARMENT_IMAGE_PLACEHOLDER,
    backImageUrl: images?.back,
    depthImageUrl: images?.frontDepth,
    backDepthImageUrl: images?.backDepth,
    hiddenFromFriends: garment.hiddenFromFriends,
    isSample: garment.isSample,
    archive: garment.archive ?? undefined,
    createdAt: garment.createdAt,
    updatedAt: garment.updatedAt,
  };
}

export function toOutfitView(
  outfit: CurrentMemberOutfit,
  ownerId: string,
  visibleGarmentIds: ReadonlySet<string>,
): Outfit {
  return {
    id: outfit.id,
    ownerId,
    name: outfit.name,
    garmentIds: outfit.garmentIds.filter((id) => visibleGarmentIds.has(id)),
    friendPictureId: outfit.friendPictureId ?? null,
    createdAt: outfit.createdAt,
    updatedAt: outfit.updatedAt,
  };
}

export async function loadMemberWardrobe(input: {
  readonly ownerId: string;
  readonly garments: Pick<CurrentMemberGarmentRepository, "listPage">;
  readonly outfits: Pick<CurrentMemberOutfitRepository, "listPage">;
  // Also read the archive (the member's own wardrobe only).
  readonly withArchive?: boolean;
  readonly resolveImages?: (
    garments: readonly CurrentMemberGarment[],
  ) => Promise<ReadonlyMap<string, GarmentImageUrls>>;
}): Promise<MemberWardrobe> {
  const [garments, archived, outfits] = await Promise.all([
    collectPages((options) => input.garments.listPage(options)),
    // Read only when asked: a friend's visit never sees the archive.
    input.withArchive ? collectPages((options) => input.garments.listPage({ ...options, archived: true })) : Promise.resolve([]),
    collectPages((options) => input.outfits.listPage(options)),
  ]);
  const images = input.resolveImages ? await input.resolveImages([...garments, ...archived]) : new Map();
  // An old look keeps its archived pieces, marked where it is shown (owner, 2026-11-26).
  const visibleGarmentIds = new Set([...garments, ...archived].map((garment) => garment.id));

  return {
    garments: garments.map((garment) => toGarmentView(garment, input.ownerId, images.get(garment.id))),
    archived: archived.map((garment) => toGarmentView(garment, input.ownerId, images.get(garment.id))),
    outfits: outfits.map((outfit) => toOutfitView(outfit, input.ownerId, visibleGarmentIds)),
  };
}
