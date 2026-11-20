import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHARACTER_JOB_MS,
  characterObjectKey,
  createMemberCharacterService,
  prepareCharacterPhoto,
  type CharacterJob,
  type MemberCharacterDependencies,
} from "@/features/profile/services/member-character";
import { CHARACTER_PROMPTS } from "@/features/profile/character-style";
import type { PredictionState } from "@/lib/server/media/replicate-predictions";

const USER = "usr_00000000-0000-4000-8000-000000000001";
const signer = {
  sign: (job: CharacterJob) => JSON.stringify(job),
  verify: (token: string) => { try { return JSON.parse(token) as CharacterJob; } catch { return null; } },
};

async function photo() {
  return new Uint8Array(await sharp({ create: { width: 40, height: 60, channels: 3, background: "#336699" } }).jpeg().toBuffer());
}

function setup(overrides: Partial<MemberCharacterDependencies> = {}, state: PredictionState = { status: "running" }) {
  let free = true;
  let clock = 1_000_000;
  const profile = {
    setCharacterUrl: vi.fn(async (url: string | null) => void url),
    claimFreeCharacter: vi.fn(async () => { const had = free; free = false; return had; }),
    releaseFreeCharacter: vi.fn(async () => { free = true; }),
  };
  const points = { spend: vi.fn(async () => ({ ok: true, balance: 9 })), refund: vi.fn(async () => {}) };
  const predictions = {
    start: vi.fn(async () => "pred_1"),
    check: vi.fn(async () => state),
    download: vi.fn(async () => new Uint8Array([9, 9])),
  };
  const store = { write: vi.fn(async () => {}), remove: vi.fn(async () => {}) };
  const pixelate = vi.fn(async (bytes: Uint8Array): Promise<Uint8Array | null> => (bytes.length ? new Uint8Array([1, 2, 3]) : null));
  const d: MemberCharacterDependencies = { userId: USER, profile, points, predictions, store, signer, pixelate, now: () => clock, ...overrides };
  return { service: createMemberCharacterService(d), profile, points, predictions, store, pixelate, tick: (ms: number) => { clock += ms; } };
}

describe("prepareCharacterPhoto", () => {
  it("cuts a plain backdrop close to the person", async () => {
    // A 1200×800 grey-white photo with a dark 100×400 figure in the middle.
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#f1f2f3"/><rect x="550" y="200" width="100" height="400" fill="#222"/></svg>`;
    const prepared = await prepareCharacterPhoto(new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer()));
    const meta = await sharp(prepared!).metadata();
    expect(meta.format).toBe("jpeg");
    // About 100 + 2×48 wide and 400 + 2×48 tall: the figure now fills most of the picture.
    expect(meta.width).toBeLessThan(220);
    expect(meta.height).toBeLessThan(520);
    expect(meta.height).toBeGreaterThan(400);
  });

  it("keeps a photo whose backdrop is busy", async () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#3a6"/><rect x="250" y="100" width="100" height="200" fill="#222"/></svg>`;
    const prepared = await prepareCharacterPhoto(new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer()));
    const meta = await sharp(prepared!).metadata();
    expect([meta.width, meta.height]).toEqual([600, 400]);
  });
});

describe("member character", () => {
  let input: Uint8Array;
  beforeEach(async () => { input = await photo(); });

  it("uses the free first run, then charges one point", async () => {
    const t = setup();
    const first = await t.service.start(input);
    expect(first.status).toBe("working");
    expect(t.points.spend).not.toHaveBeenCalled();
    const second = await t.service.start(input);
    expect(second.status).toBe("working");
    expect(t.points.spend).toHaveBeenCalledWith(1, expect.stringMatching(/^character:/));
    const sent = t.predictions.start.mock.calls[0] as unknown as [{ model: string; input: { image_input: string[] } }];
    expect(sent[0].model).toBe("google/nano-banana");
    expect(sent[0].input.image_input[0]).toMatch(/^data:image\/jpeg;base64,/);
  });

  it("reports a member short of points without starting", async () => {
    const t = setup();
    await t.service.start(input);
    t.points.spend.mockResolvedValueOnce({ ok: false, balance: 0 });
    expect(await t.service.start(input)).toEqual({ status: "points-short", cost: 1, balance: 0 });
    expect(t.predictions.start).toHaveBeenCalledTimes(1);
  });

  it("charges nothing for a member who is not charged", async () => {
    const t = setup({ points: null });
    expect((await t.service.start(input)).status).toBe("working");
    expect(t.profile.claimFreeCharacter).not.toHaveBeenCalled();
  });

  it("asks the model for the look the member picked", async () => {
    const t = setup();
    await t.service.start(input, "chibi");
    await t.service.start(input);
    const prompts = t.predictions.start.mock.calls.map((call) => (call as unknown as [{ input: { prompt: string } }])[0].input.prompt);
    expect(prompts).toEqual([CHARACTER_PROMPTS.chibi, CHARACTER_PROMPTS.pose]);
    expect(prompts[0]).not.toBe(prompts[1]);
  });

  it("refuses what is not a photo", async () => {
    const t = setup();
    expect(await t.service.start(new Uint8Array([1, 2, 3]))).toEqual({ status: "not-a-photo" });
    expect(t.profile.claimFreeCharacter).not.toHaveBeenCalled();
  });

  it("keeps the sprite and its address when the run succeeds", async () => {
    const t = setup({}, { status: "succeeded", output: "https://replicate.delivery/x.png" });
    const started = await t.service.start(input);
    if (started.status !== "working") throw new Error("not started");
    const done = await t.service.advance(started.token);
    expect(done.status).toBe("ready");
    expect(t.store.write).toHaveBeenCalledWith(characterObjectKey(USER), new Uint8Array([1, 2, 3]), "image/png");
    expect(t.profile.setCharacterUrl).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`^/api/character/${USER}\\?v=[0-9a-f]{12}$`)));
  });

  it("gives the free run back when the model fails", async () => {
    const t = setup({}, { status: "failed" });
    const started = await t.service.start(input);
    if (started.status !== "working") throw new Error("not started");
    expect(await t.service.advance(started.token)).toEqual({ status: "failed" });
    expect(t.profile.releaseFreeCharacter).toHaveBeenCalled();
  });

  it("gives the point back when the picture cannot be cleaned", async () => {
    const t = setup({}, { status: "succeeded", output: "https://replicate.delivery/x.png" });
    await t.service.start(input);
    t.pixelate.mockResolvedValueOnce(null);
    const started = await t.service.start(input);
    if (started.status !== "working") throw new Error("not started");
    expect(await t.service.advance(started.token)).toEqual({ status: "failed" });
    const charge = (t.points.spend.mock.calls[0] as unknown as [number, string])[1];
    expect(t.points.refund).toHaveBeenCalledWith(charge);
    expect(t.store.write).not.toHaveBeenCalled();
  });

  it("gives back when the model cannot be started", async () => {
    const t = setup();
    t.predictions.start.mockRejectedValueOnce(new Error("busy"));
    expect(await t.service.start(input)).toEqual({ status: "failed" });
    expect(t.profile.releaseFreeCharacter).toHaveBeenCalled();
  });

  it("refuses an old job or another member's job", async () => {
    const t = setup();
    const started = await t.service.start(input);
    if (started.status !== "working") throw new Error("not started");
    const other = JSON.stringify({ ...JSON.parse(started.token), userId: "usr_00000000-0000-4000-8000-000000000002" });
    expect(await t.service.advance(other)).toEqual({ status: "not-found" });
    t.tick(CHARACTER_JOB_MS + 1);
    expect(await t.service.advance(started.token)).toEqual({ status: "not-found" });
    expect(t.predictions.check).not.toHaveBeenCalled();
  });

  it("removes the character", async () => {
    const t = setup();
    await t.service.remove();
    expect(t.profile.setCharacterUrl).toHaveBeenCalledWith(null);
    expect(t.store.remove).toHaveBeenCalledWith([characterObjectKey(USER)]);
  });
});
