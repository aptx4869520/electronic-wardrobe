import { describe, expect, it } from "vitest";
import { isFull, limitOf, PACKS, POINT_COST, priceFor, VIP, vipPackPoints } from "@/features/credits/pricing";
import { toolCost, upscaleCost, type ToolRequest } from "@/features/photo-tools/options";
import { VIDEO_SIZES, type VideoSize } from "@/features/try-on/services/look-video-service";

describe("what each tier keeps (ADR 0102)", () => {
  it("lets a free member keep 100 pieces, 3 packing lists and 20 wishes", () => {
    expect(isFull("free", "pieces", 99)).toBe(false);
    expect(isFull("free", "pieces", 100)).toBe(true);
    expect(isFull("free", "packingLists", 3)).toBe(true);
    expect(isFull("free", "wishes", 19)).toBe(false);
  });

  it("gives Standard 300 pieces, and Plus and Pro no limit", () => {
    expect(limitOf("standard", "pieces")).toBe(300);
    expect(isFull("standard", "pieces", 300)).toBe(true);
    expect(isFull("plus", "pieces", 100_000)).toBe(false);
    expect(isFull("pro", "wishes", 100_000)).toBe(false);
  });

  it("keeps one body for everyone but Pro, which keeps five (ADR 0103)", () => {
    expect(isFull("plus", "bodies", 1)).toBe(true);
    expect(isFull("free", "bodies", 0)).toBe(false);
    expect(isFull("pro", "bodies", 4)).toBe(false);
    expect(isFull("pro", "bodies", 5)).toBe(true);
  });
});

describe("the first-month offer (ADR 0102)", () => {
  it("prices only the Standard month at NT$99, and only before a first pass", () => {
    expect(priceFor("monthly", true)).toBe(99);
    expect(priceFor("monthly", false)).toBe(199);
    expect(priceFor("yearly", true)).toBe(1990);
    expect(priceFor("plus_monthly", true)).toBe(399);
    expect(priceFor("pack50", true)).toBe(350);
  });
});

describe("VIP packs at cost (ADR 0110)", () => {
  it("works out a pack's points from its price, never fewer than the list's at the usual fee", () => {
    expect(PACKS.map((pack) => vipPackPoints(pack.priceNtd, VIP.feePercent))).toEqual([118, 305, 747]);
    for (const pack of PACKS) expect(vipPackPoints(pack.priceNtd, VIP.maxFeePercent)).toBeGreaterThan(pack.points);
    expect(vipPackPoints(1, 10)).toBe(0);
  });

  it("earns at least the fee on every pack after tax and ECPay", () => {
    for (const { priceNtd } of PACKS) for (const fee of [0, 10, 50]) {
      const net = priceNtd / 1.05 - Math.max(5, priceNtd * 0.0275) - 1;
      expect(vipPackPoints(priceNtd, fee) * 2.475 * (1 + fee / 100)).toBeLessThanOrEqual(net);
    }
  });

  // What each priced step costs its provider, in FASHN credits (US$0.075); ADR 0099, 0103, 0108. A new
  // price must be added here: one below its cost would sell VIP points at a loss.
  it("prices no step below its provider's cost, the premise VIP packs stand on", () => {
    const credits: Record<keyof typeof POINT_COST, number> = {
      piece: 2, turn: 2, cutout: 1, upload: 0, photoStep: 2, touchUpPackshot: 3, touchUpRepair: 0.6, character: 0.52, characterSlot: 0,
      aiPick: 0.02, hdStep: 1, photoPortrait: 5, hdPortrait: 6, scene: 1.79,
    };
    for (const key of Object.keys(POINT_COST) as (keyof typeof POINT_COST)[]) expect(POINT_COST[key], key).toBeGreaterThanOrEqual(credits[key]);
    const tools: [ToolRequest, number][] = [
      [{ kind: "edit", prompt: "abc", resolution: "1k" }, 2], [{ kind: "edit", prompt: "abc", resolution: "2k" }, 3],
      [{ kind: "reframe", ratio: "1:1", resolution: "1k" }, 2], [{ kind: "reframe", ratio: "1:1", resolution: "2k" }, 3],
      [{ kind: "model-swap", prompt: "abc", resolution: "1k" }, 2], [{ kind: "model-swap", prompt: "abc", resolution: "2k", referenceId: "tryon_x" }, 6],
      [{ kind: "model-create", prompt: "abc", ratio: "1:1", resolution: "1k" }, 2], [{ kind: "background-remove" }, 1],
    ];
    for (const [request, cost] of tools) expect(toolCost(request), request.kind).toBeGreaterThanOrEqual(cost);
    const videos: Record<VideoSize, number> = { "5s-720p": 3, "5s-1080p": 6, "10s-1080p": 12 };
    for (const size of Object.keys(VIDEO_SIZES) as VideoSize[]) expect(VIDEO_SIZES[size].points, size).toBeGreaterThanOrEqual(videos[size]);
    for (let used = 1; used <= 8; used += 1) expect(upscaleCost(used)).toBeGreaterThanOrEqual(used);
  });
});
