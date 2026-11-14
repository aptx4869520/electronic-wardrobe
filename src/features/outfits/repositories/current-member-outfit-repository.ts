// Ported from the Firestore trial (feature/firebase-private-data, f06e124). A repository
// instance is bound to one authorized member context; no method accepts an owner, user, or
// workspace ID.

export const CURRENT_MEMBER_OUTFIT_NAME_MAX_LENGTH = 48;
export const CURRENT_MEMBER_OUTFIT_MAX_GARMENTS = 20;

export interface CurrentMemberOutfit {
  readonly id: string;
  readonly name: string;
  // In display order.
  readonly garmentIds: readonly string[];
  // The try-on picture pinned for friends (ADR 0078), null for the default mannequin's.
  readonly friendPictureId?: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateCurrentMemberOutfitInput {
  // Client-generated `outfit_<uuid>`, reused only to retry the same save. Creating again with
  // the same ID and identical content returns the stored outfit instead of a duplicate.
  readonly id: string;
  readonly name: string;
  readonly garmentIds: readonly string[];
}

export type UpdateCurrentMemberOutfitInput = Partial<Omit<CreateCurrentMemberOutfitInput, "id">>;

export interface CurrentMemberOutfitPageOptions {
  readonly limit?: number;
  readonly after?: string;
}

export interface CurrentMemberOutfitPage {
  readonly items: readonly CurrentMemberOutfit[];
  readonly nextCursor: string | null;
}

export interface CurrentMemberOutfitRepository {
  // Newest first, ties broken by ID.
  listPage(options?: CurrentMemberOutfitPageOptions): Promise<CurrentMemberOutfitPage>;
  // Returns null both for missing outfits and for outfits in another member's workspace.
  getById(id: string): Promise<CurrentMemberOutfit | null>;
  create(input: CreateCurrentMemberOutfitInput): Promise<CurrentMemberOutfit>;
  // Replacing garmentIds swaps the whole list atomically; on failure the outfit is unchanged.
  update(id: string, input: UpdateCurrentMemberOutfitInput): Promise<CurrentMemberOutfit>;
  remove(id: string): Promise<void>;
}
