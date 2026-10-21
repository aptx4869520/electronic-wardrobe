import { describe, expect, it, vi } from "vitest";
import { SAMPLE_LOOK_NAME, SAMPLE_PIECES } from "@/features/samples/sample-pieces";
import { seedSamplePieces } from "@/features/samples/server/seed-sample-pieces";

function fakes(readAsset?: (asset: string, file: string) => Promise<Uint8Array | null>) {
  let next = 0;
  const garments = {
    create: vi.fn(async (input: { name: string }, options?: { sample?: boolean }) => ({ id: `garment_${++next}`, name: input.name, options })),
  };
  const images = { adoptImage: vi.fn(async () => ({ displayKey: "key" })) };
  const outfits = { create: vi.fn(async (input: unknown) => input) };
  return {
    garments,
    images,
    outfits,
    run: () => seedSamplePieces({
      garments: garments as never,
      images: images as never,
      outfits: outfits as never,
      readAsset,
    }),
  };
}

describe("seedSamplePieces", () => {
  it("adds every sample piece with its images and depth maps, then one look wearing them", async () => {
    const seed = fakes();
    const { garmentIds } = await seed.run();

    expect(garmentIds).toHaveLength(SAMPLE_PIECES.length);
    expect(seed.garments.create).toHaveBeenCalledTimes(SAMPLE_PIECES.length);
    for (const call of seed.garments.create.mock.calls) expect(call[1]).toEqual({ sample: true });

    // A front and a back for each piece, read from the shipped asset folder.
    expect(seed.images.adoptImage).toHaveBeenCalledTimes(SAMPLE_PIECES.length * 2);
    const coatFront = seed.images.adoptImage.mock.calls[0] as unknown as [{ role: string; image: { bytes: Uint8Array; width: number }; depthMap?: Uint8Array }];
    expect(coatFront[0].role).toBe("front");
    expect(coatFront[0].image.bytes.byteLength).toBeGreaterThan(1000);
    expect(coatFront[0].image.width).toBe(1024);
    expect(coatFront[0].depthMap?.byteLength).toBeGreaterThan(1000);

    expect(seed.outfits.create).toHaveBeenCalledTimes(1);
    expect(seed.outfits.create.mock.calls[0][0]).toMatchObject({ name: SAMPLE_LOOK_NAME, garmentIds });
    expect((seed.outfits.create.mock.calls[0][0] as { id: string }).id).toMatch(
      /^outfit_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it("skips a piece whose front image is missing, and adds no look when none could be added", async () => {
    const seed = fakes(async () => null);
    expect(await seed.run()).toEqual({ garmentIds: [] });
    expect(seed.garments.create).not.toHaveBeenCalled();
    expect(seed.outfits.create).not.toHaveBeenCalled();
  });
});
