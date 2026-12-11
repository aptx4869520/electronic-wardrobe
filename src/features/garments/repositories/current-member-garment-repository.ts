import type { GarmentMeasurements } from "@/features/garments/measurements";
import type { GarmentCategory, GarmentSeason, GarmentStyle } from "@/features/garments/types";

// Ported from the Firestore trial (feature/firebase-private-data, f06e124) so its UI and
// services can move onto PostgreSQL unchanged. A repository instance is bound to one
// authorized member context when it is created; no method accepts an owner, user, or
// workspace ID, so callers cannot redirect a read or write to someone else's data.

// The archive (owner, 2026-11-26): sold, given away, donated, thrown out, or stored (still owned).
export const ARCHIVE_REASONS = ["sold", "given", "donated", "discarded", "stored"] as const;
export type ArchiveReason = (typeof ARCHIVE_REASONS)[number];
export const SOLD_CHANNELS = ["marketplace", "friend", "resale_shop", "other"] as const;
export type SoldChannel = (typeof SOLD_CHANNELS)[number];

export interface GarmentArchive {
  readonly reason: ArchiveReason;
  // YYYY-MM-DD: the day it left or was put away.
  readonly on: string;
  // Only for a sale.
  readonly soldPrice: number | null;
  readonly soldChannel: SoldChannel | null;
  readonly note: string | null;
}

export interface CurrentMemberGarment {
  readonly id: string;
  readonly name: string;
  readonly brand: string | null;
  readonly category: GarmentCategory;
  // The kind of bag or accessory (ADR 0047).
  readonly subcategory: string | null;
  readonly color: string | null;
  readonly material: string | null;
  // The size on its tag (ADR 0091).
  readonly size: string | null;
  readonly season: GarmentSeason | null;
  // The collection it was shown in (ADR 0113), "2026-SS", and the maker's style number.
  readonly collection: string | null;
  readonly styleNumber: string | null;
  readonly notes: string | null;
  // ADR 0048: whole New Taiwan dollars, and up to three style tags.
  readonly purchasePrice: number | null;
  // When it was bought (ADR 0099), YYYY-MM-DD, if the member knows.
  readonly purchasedOn: string | null;
  readonly styles: readonly GarmentStyle[];
  // Flat sizes in cm (ADR 0052), checked by parseMeasurements before they are saved.
  readonly measurements: GarmentMeasurements | null;
  // The garment's canonical front image asset, or null. Read-only here: choosing a cover
  // belongs to the media repository once the image storage ADR is decided (ADR 0007).
  readonly primaryMediaId: string | null;
  // Kept out of what friends see (ADR 0030).
  readonly hiddenFromFriends: boolean;
  // Added with a new account (ADR 0044); otherwise an ordinary piece.
  readonly isSample: boolean;
  // Null while the piece is in the wardrobe.
  readonly archive: GarmentArchive | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateCurrentMemberGarmentInput {
  readonly name: string;
  readonly brand?: string | null;
  readonly category: GarmentCategory;
  readonly subcategory?: string | null;
  readonly color?: string | null;
  readonly material?: string | null;
  readonly size?: string | null;
  readonly season?: GarmentSeason | null;
  readonly collection?: string | null;
  readonly styleNumber?: string | null;
  readonly notes?: string | null;
  readonly purchasePrice?: number | null;
  readonly purchasedOn?: string | null;
  readonly styles?: readonly GarmentStyle[];
  readonly measurements?: GarmentMeasurements | null;
}

export type UpdateCurrentMemberGarmentMetadataInput = Partial<CreateCurrentMemberGarmentInput>;

export interface CurrentMemberGarmentPageOptions {
  readonly limit?: number;
  // The archive instead of the wardrobe (owner, 2026-11-26). The wardrobe is the default.
  readonly archived?: boolean;
  // Opaque value from a previous page's `nextCursor`.
  readonly after?: string;
}

export interface CurrentMemberGarmentPage {
  readonly items: readonly CurrentMemberGarment[];
  readonly nextCursor: string | null;
}

export interface CurrentMemberGarmentRepository {
  // Newest first, ties broken by ID, so pages stay stable when timestamps match.
  listPage(options?: CurrentMemberGarmentPageOptions): Promise<CurrentMemberGarmentPage>;
  // Returns null both for missing garments and for garments in another member's workspace.
  getById(id: string): Promise<CurrentMemberGarment | null>;
  // A sample piece (ADR 0044) starts hidden from friends.
  create(input: CreateCurrentMemberGarmentInput, options?: { readonly sample?: boolean }): Promise<CurrentMemberGarment>;
  updateMetadata(id: string, input: UpdateCurrentMemberGarmentMetadataInput): Promise<CurrentMemberGarment>;
  // Refuses (RepositoryConflictError) while saved looks use the piece, unless `fromLooks`: then it
  // leaves those looks in the same transaction, and a look left with no pieces is deleted.
  remove(id: string, options?: { readonly fromLooks?: boolean }): Promise<void>;
  // The member's sample pieces (ADR 0044) by name, oldest first when names repeat.
  sampleIdsByName(): Promise<ReadonlyMap<string, string>>;
  // Every brand written on the member's pieces, each once (for the Brand list, ownBrands).
  brands(): Promise<readonly string[]>;
  // Whether the member has added a piece themselves; the samples do not count.
  hasOwnPieces(): Promise<boolean>;
  // Names of the saved looks that use the piece, newest first.
  lookNamesUsing(id: string): Promise<readonly string[]>;
  // Returns false when the garment is not in this workspace.
  setHiddenFromFriends(id: string, hidden: boolean): Promise<boolean>;
  // Moves a piece into the archive, or changes its archive details; null for a piece not found.
  // A sale's price and channel are dropped for any other reason.
  archive(id: string, archive: GarmentArchive): Promise<CurrentMemberGarment | null>;
  // Moves an archived piece back into the wardrobe; false when it is not found.
  unarchive(id: string): Promise<boolean>;
}
