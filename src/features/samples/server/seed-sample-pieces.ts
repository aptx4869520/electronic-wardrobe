import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { CurrentMemberGarmentRepository } from "@/features/garments/repositories/current-member-garment-repository";
import type { GarmentImageService } from "@/features/media/services/garment-image-upload";
import type { CurrentMemberOutfitRepository } from "@/features/outfits/repositories/current-member-outfit-repository";
import { SAMPLE_LOOK_NAME, SAMPLE_PIECES } from "@/features/samples/sample-pieces";

// The asset folder ships with the sign-in route through `outputFileTracingIncludes` (next.config.ts).
const ASSET_ROOT = path.join(process.cwd(), "src/features/samples/assets");
const SAMPLE_EDGE = 1024;
const PROCESSOR_VERSION = "sample-v1";

export interface SampleSeedDependencies {
  readonly garments: Pick<CurrentMemberGarmentRepository, "create">;
  readonly images: Pick<GarmentImageService, "adoptImage">;
  readonly outfits: Pick<CurrentMemberOutfitRepository, "create">;
  readonly readAsset?: (asset: string, file: string) => Promise<Uint8Array | null>;
}

async function readAssetFile(asset: string, file: string): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await readFile(path.join(ASSET_ROOT, asset, file)));
  } catch {
    return null;
  }
}

const sha256 = (bytes: Uint8Array) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

// Gives a new account its sample pieces and look (ADR 0044). Called once, right after the account
// is created. Best effort: a piece whose image cannot be read is skipped, and the caller keeps the
// sign-in going whatever happens here.
export async function seedSamplePieces(dependencies: SampleSeedDependencies): Promise<{ readonly garmentIds: readonly string[] }> {
  const readAsset = dependencies.readAsset ?? readAssetFile;
  const garmentIds: string[] = [];

  for (const piece of SAMPLE_PIECES) {
    const front = await readAsset(piece.asset, "front.webp");
    if (!front) continue;
    const garment = await dependencies.garments.create(piece.garment, { sample: true });
    for (const role of ["front", "back"] as const) {
      const bytes = role === "front" ? front : await readAsset(piece.asset, "back.webp");
      if (!bytes) continue;
      await dependencies.images.adoptImage({
        garmentId: garment.id,
        role,
        image: { bytes, mimeType: "image/webp", width: SAMPLE_EDGE, height: SAMPLE_EDGE, checksum: sha256(bytes) },
        processorVersion: PROCESSOR_VERSION,
        depthMap: (await readAsset(piece.asset, `${role}-depth.png`)) ?? undefined,
      });
    }
    garmentIds.push(garment.id);
  }

  if (garmentIds.length > 0) {
    await dependencies.outfits.create({ id: `outfit_${randomUUID()}`, name: SAMPLE_LOOK_NAME, garmentIds });
  }
  return { garmentIds };
}
