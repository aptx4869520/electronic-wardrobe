import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { CurrentMemberGarmentRepository } from "@/features/garments/repositories/current-member-garment-repository";
import type { GarmentImageService } from "@/features/media/services/garment-image-upload";
import type { CurrentMemberOutfitRepository } from "@/features/outfits/repositories/current-member-outfit-repository";
import { SAMPLE_PIECES, type SampleAsset, type SampleSet } from "@/features/samples/sample-pieces";

// The asset folder ships with the routes that seed through `outputFileTracingIncludes` (next.config.ts).
const ASSET_ROOT = path.join(process.cwd(), "src/features/samples/assets");
const SAMPLE_EDGE = 1024;
const PROCESSOR_VERSION = "sample-v1";

export interface SampleSeedDependencies {
  readonly garments: Pick<CurrentMemberGarmentRepository, "create" | "sampleIdsByName">;
  readonly images: Pick<GarmentImageService, "adoptImage">;
  readonly outfits: Pick<CurrentMemberOutfitRepository, "create">;
  readonly readAsset?: (asset: string, file: string) => Promise<Uint8Array | null>;
}

export interface SampleSeedResult {
  // Pieces added by this call; pieces the member already had as samples are not added again.
  readonly addedGarmentIds: readonly string[];
  readonly addedLooks: number;
}

async function readAssetFile(asset: string, file: string): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await readFile(path.join(ASSET_ROOT, asset, file)));
  } catch {
    return null;
  }
}

const sha256 = (bytes: Uint8Array) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

// Gives the member a set of sample pieces and looks (ADR 0044). A piece is skipped when the member
// already has a sample piece of that name (only samples are compared, so their own pieces never
// block one), and a look is added only when at least one of its pieces was added now. A piece whose
// image cannot be read is skipped, and so is a look missing a piece.
export async function seedSamplePieces(dependencies: SampleSeedDependencies, set: SampleSet): Promise<SampleSeedResult> {
  const readAsset = dependencies.readAsset ?? readAssetFile;
  const existing = await dependencies.garments.sampleIdsByName();
  const ids = new Map<SampleAsset, string>();
  const added = new Set<SampleAsset>();

  for (const asset of set.pieces) {
    const piece = SAMPLE_PIECES[asset];
    const already = existing.get(piece.name);
    if (already) {
      ids.set(asset, already);
      continue;
    }
    const front = await readAsset(asset, "front.webp");
    if (!front) continue;
    const garment = await dependencies.garments.create(piece, { sample: true });
    for (const role of ["front", "back"] as const) {
      const bytes = role === "front" ? front : await readAsset(asset, "back.webp");
      if (!bytes) continue;
      await dependencies.images.adoptImage({
        garmentId: garment.id,
        role,
        image: { bytes, mimeType: "image/webp", width: SAMPLE_EDGE, height: SAMPLE_EDGE, checksum: sha256(bytes) },
        processorVersion: PROCESSOR_VERSION,
        depthMap: (await readAsset(asset, `${role}-depth.png`)) ?? undefined,
      });
    }
    ids.set(asset, garment.id);
    added.add(asset);
  }

  let addedLooks = 0;
  for (const look of set.looks) {
    const garmentIds = look.pieces.map((asset) => ids.get(asset));
    if (!look.pieces.some((asset) => added.has(asset)) || garmentIds.some((id) => !id)) continue;
    await dependencies.outfits.create({ id: `outfit_${randomUUID()}`, name: look.name, garmentIds: garmentIds as string[] });
    addedLooks += 1;
  }

  return { addedGarmentIds: [...added].map((asset) => ids.get(asset) as string), addedLooks };
}
