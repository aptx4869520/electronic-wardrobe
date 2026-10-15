// Asset and cover-link records for one member's garment images (docs/MEDIA_ARCHITECTURE.md
// step 1). Bound to an authorized workspace when created; no method accepts a workspace or
// owner ID. Object bytes live in a media object store; this repository only tracks records.

export type GarmentImageRole = "front" | "back";

export const GARMENT_IMAGE_ROLES: readonly GarmentImageRole[] = ["front", "back"];

// Where an asset's bytes are stored. Used only on the server; never sent to the browser.
export interface StoredObjectLocator {
  readonly assetId: string;
  readonly storageProvider: string;
  readonly storageKey: string;
}

export interface BeginGarmentImageUploadInput {
  readonly assetId: string;
  readonly garmentId: string;
  readonly storageProvider: string;
  // Where the browser uploads the source image.
  readonly sourceKey: string;
  readonly mimeType: string;
  readonly byteSize: number;
}

export interface PendingGarmentImage extends StoredObjectLocator {
  readonly mimeType: string;
  readonly byteSize: number;
}

export interface CompleteGarmentImageUploadInput {
  readonly assetId: string;
  readonly garmentId: string;
  readonly role: GarmentImageRole;
  // Where the processed display image is stored (may differ from the source key).
  readonly storageKey: string;
  readonly mimeType: string;
  readonly byteSize: number;
  readonly checksum: string;
  readonly width: number;
  readonly height: number;
  readonly processorVersion: string;
}

export interface GarmentImageSet {
  readonly front?: StoredObjectLocator;
  readonly back?: StoredObjectLocator;
}

export interface CurrentMemberGarmentMediaRepository {
  // Records a pending upload for one of the member's garments. Repeating the same call (same
  // asset ID and source key) is a no-op so a retried begin cannot create a second record.
  beginUpload(input: BeginGarmentImageUploadInput): Promise<PendingGarmentImage>;
  getPending(assetId: string): Promise<PendingGarmentImage | null>;
  // Uploads begun since `since`, in any state; the daily processing quota counts attempts.
  countUploadsSince(since: Date): Promise<number>;
  // Marks the asset ready and makes it the garment's image for `role` in one transaction. The
  // image it replaces moves to `deleting` and is returned so its object can be removed.
  // Completing an asset that is already this garment's image for `role` returns { replaced: null }.
  completeUpload(input: CompleteGarmentImageUploadInput): Promise<{ readonly replaced: StoredObjectLocator | null }>;
  markFailed(assetId: string): Promise<void>;
  // Ready front and back images of the given garments; garments without images are absent.
  listGarmentImages(garmentIds: readonly string[]): Promise<ReadonlyMap<string, GarmentImageSet>>;
  // Images whose objects still need removal: replaced covers and images of deleted garments
  // (the garment repository's remove() queues those).
  listDeleting(limit: number): Promise<readonly StoredObjectLocator[]>;
  // Removes the record of an asset in `deleting` after its object is gone. Idempotent.
  forgetDeleted(assetId: string): Promise<void>;
}
