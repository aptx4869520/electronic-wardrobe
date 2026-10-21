import { describe, expect, it, vi } from "vitest";
import { DEMO_WARDROBE_SAMPLES, NEW_ACCOUNT_SAMPLES, SAMPLE_PIECES } from "@/features/samples/sample-pieces";
import { seedSamplePieces } from "@/features/samples/server/seed-sample-pieces";

function fakes(options: {
  readonly existing?: ReadonlyMap<string, string>;
  readonly readAsset?: (asset: string, file: string) => Promise<Uint8Array | null>;
} = {}) {
  let next = 0;
  const garments = {
    create: vi.fn(async (input: { name: string }, settings?: { sample?: boolean }) => ({ id: `garment_${++next}`, name: input.name, settings })),
    sampleIdsByName: vi.fn(async () => options.existing ?? new Map<string, string>()),
  };
  const images = { adoptImage: vi.fn(async () => ({ displayKey: "key" })) };
  const outfits = { create: vi.fn(async (input: { name: string; garmentIds: readonly string[] }) => input) };
  const dependencies = { garments, images, outfits, readAsset: options.readAsset } as never;
  return { garments, images, outfits, dependencies };
}

describe("seedSamplePieces", () => {
  it("adds a new account's pieces with their images and depth maps, then the look wearing them", async () => {
    const seed = fakes();
    const result = await seedSamplePieces(seed.dependencies, NEW_ACCOUNT_SAMPLES);

    expect(result).toEqual({ addedGarmentIds: ["garment_1", "garment_2", "garment_3", "garment_4"], addedLooks: 1 });
    for (const call of seed.garments.create.mock.calls) expect(call[1]).toEqual({ sample: true });

    // A front and a back for each piece, read from the shipped asset folder.
    expect(seed.images.adoptImage).toHaveBeenCalledTimes(8);
    const coatFront = seed.images.adoptImage.mock.calls[0] as unknown as [{ role: string; image: { bytes: Uint8Array; width: number }; depthMap?: Uint8Array }];
    expect(coatFront[0].role).toBe("front");
    expect(coatFront[0].image.bytes.byteLength).toBeGreaterThan(1000);
    expect(coatFront[0].image.width).toBe(1024);
    expect(coatFront[0].depthMap?.byteLength).toBeGreaterThan(1000);

    const look = seed.outfits.create.mock.calls[0][0] as { id: string; name: string; garmentIds: readonly string[] };
    expect(look).toMatchObject({ name: "Sample look", garmentIds: result.addedGarmentIds });
    expect(look.id).toMatch(/^outfit_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it("ships every demo piece's images", async () => {
    const seed = fakes();
    const result = await seedSamplePieces(seed.dependencies, DEMO_WARDROBE_SAMPLES);
    expect(result.addedGarmentIds).toHaveLength(Object.keys(SAMPLE_PIECES).length);
    expect(result.addedLooks).toBe(3);
    expect(seed.images.adoptImage).toHaveBeenCalledTimes(Object.keys(SAMPLE_PIECES).length * 2);
  });

  it("skips pieces the member already has as samples and reuses them in looks", async () => {
    const existing = new Map([[SAMPLE_PIECES["black-wool-coat"].name, "garment_old_coat"]]);
    const seed = fakes({ existing });
    const result = await seedSamplePieces(seed.dependencies, NEW_ACCOUNT_SAMPLES);

    expect(result.addedGarmentIds).toHaveLength(3);
    expect(seed.garments.create.mock.calls.map((call) => call[0].name)).not.toContain(SAMPLE_PIECES["black-wool-coat"].name);
    expect(seed.outfits.create.mock.calls[0][0].garmentIds[0]).toBe("garment_old_coat");
  });

  it("adds nothing, not even a look, when every piece is already there", async () => {
    const existing = new Map(NEW_ACCOUNT_SAMPLES.pieces.map((asset, index) => [SAMPLE_PIECES[asset].name, `garment_old_${index}`]));
    const seed = fakes({ existing });
    expect(await seedSamplePieces(seed.dependencies, NEW_ACCOUNT_SAMPLES)).toEqual({ addedGarmentIds: [], addedLooks: 0 });
    expect(seed.garments.create).not.toHaveBeenCalled();
    expect(seed.outfits.create).not.toHaveBeenCalled();
  });

  it("skips a piece whose front image is missing, and a look missing a piece", async () => {
    const seed = fakes({ readAsset: async () => null });
    expect(await seedSamplePieces(seed.dependencies, NEW_ACCOUNT_SAMPLES)).toEqual({ addedGarmentIds: [], addedLooks: 0 });
    expect(seed.outfits.create).not.toHaveBeenCalled();
  });
});
