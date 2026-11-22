import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  characterObjectKey,
  createMemberCharacterService,
  FREE_CHARACTER_SLOTS,
  savedCharacterKey,
  type CharacterJob,
} from "@/features/profile/services/member-character";
import type { CharacterHistory, CharacterHistoryRepository, SavedCharacter } from "@/features/profile/repositories/postgres-character-history-repository";

const USER = "usr_00000000-0000-4000-8000-000000000001";
const signer = {
  sign: (job: CharacterJob) => JSON.stringify(job),
  verify: (token: string) => { try { return JSON.parse(token) as CharacterJob; } catch { return null; } },
};

// An in-memory history with the same rules as the table.
function memoryHistory(start: Partial<CharacterHistory> = {}) {
  const state = { saved: [...(start.saved ?? [])] as SavedCharacter[], activeId: start.activeId ?? null, currentUrl: start.currentUrl ?? null, slots: start.slots ?? 0 };
  let clock = 0;
  const repo: CharacterHistoryRepository = {
    read: async () => ({ ...state, saved: [...state.saved].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }),
    add: async (entry) => { clock += 1; state.saved.push({ ...entry, createdAt: new Date(Date.UTC(2026, 10, 22, 0, 0, clock)).toISOString() }); },
    setActive: async (id, url) => { state.activeId = id; state.currentUrl = url; },
    remove: async (id) => { state.saved = state.saved.filter((entry) => entry.id !== id); },
    addSlot: async () => { state.slots += 1; return state.slots; },
  };
  return { repo, state };
}

function setup(history: ReturnType<typeof memoryHistory>, options: { readonly charged?: boolean } = {}) {
  const files = new Map<string, Uint8Array>();
  const store = {
    write: vi.fn(async (key: string, bytes: Uint8Array) => { files.set(key, bytes); }),
    remove: vi.fn(async (keys: readonly string[]) => { for (const key of keys) files.delete(key); }),
    read: vi.fn(async (key: string) => files.get(key) ?? new Uint8Array()),
  };
  const points = { spend: vi.fn(async () => ({ ok: true, balance: 9 })), refund: vi.fn(async () => {}) };
  const profile = { setCharacterUrl: vi.fn(async () => {}), claimFreeCharacter: vi.fn(async () => false), releaseFreeCharacter: vi.fn(async () => {}) };
  const predictions = { start: vi.fn(async () => "pred_1"), check: vi.fn(async () => ({ status: "succeeded" as const, output: "https://x" })), download: vi.fn(async () => new Uint8Array([9])) };
  let sprite = 0;
  const service = createMemberCharacterService({
    userId: USER, profile, points: options.charged === false ? null : points, predictions, store, signer,
    pixelate: async () => new Uint8Array([++sprite]), now: () => 1_000_000, history: history.repo,
  });
  return { service, store, points, files, predictions };
}

async function photo() {
  return new Uint8Array(await sharp({ create: { width: 40, height: 60, channels: 3, background: "#336699" } }).jpeg().toBuffer());
}

async function make(t: ReturnType<typeof setup>, input: Uint8Array) {
  const started = await t.service.start(input, "chibi");
  if (started.status !== "working") throw new Error(started.status);
  return t.service.advance(started.token);
}

describe("saved characters (ADR 0098)", () => {
  let input: Uint8Array;
  beforeEach(async () => { input = await photo(); });

  it("keeps each new character in its own file and puts it in use", async () => {
    const history = memoryHistory();
    const t = setup(history);
    await make(t, input);
    await make(t, input);
    expect(history.state.saved).toHaveLength(2);
    expect(history.state.activeId).toBe(history.state.saved[1].id);
    expect(history.state.saved[0]).toMatchObject({ style: "chibi" });
    expect(t.files.has(savedCharacterKey(USER, history.state.saved[0].id))).toBe(true);
    expect(t.files.get(characterObjectKey(USER))).toEqual(new Uint8Array([2]));
  });

  it("never deletes for a new one: a full set asks first and charges nothing", async () => {
    const saved = Array.from({ length: FREE_CHARACTER_SLOTS }, (_, index) => ({ id: `chr_${index}`, objectKey: `k${index}`, style: null, version: "v", createdAt: `2026-11-0${index + 1}T00:00:00.000Z` }));
    const t = setup(memoryHistory({ saved, activeId: "chr_0" }));
    expect(await t.service.start(input, "pose")).toEqual({ status: "full", saved: 7, capacity: 7 });
    expect(t.points.spend).not.toHaveBeenCalled();
    expect(t.predictions.start).not.toHaveBeenCalled();
  });

  it("sells one more place for a point, for good", async () => {
    const history = memoryHistory();
    const t = setup(history);
    expect(await t.service.addSlot()).toEqual({ status: "added", capacity: 8 });
    expect(t.points.spend).toHaveBeenCalledWith(1, expect.stringMatching(/^character-slot:/));
  });

  it("puts no limit on a member who is never charged", async () => {
    const t = setup(memoryHistory(), { charged: false });
    expect((await t.service.saved()).capacity).toBeNull();
    expect(await t.service.addSlot()).toEqual({ status: "unlimited" });
  });

  it("switches to a saved one, and deleting the one in use falls back to the newest left", async () => {
    const history = memoryHistory();
    const t = setup(history);
    await make(t, input);
    await make(t, input);
    const [first, second] = history.state.saved;
    expect(await t.service.choose(first.id)).toBe(true);
    expect(history.state.activeId).toBe(first.id);
    expect(t.files.get(characterObjectKey(USER))).toEqual(new Uint8Array([1]));
    expect(await t.service.discard(first.id)).toBe(true);
    expect(history.state.activeId).toBe(second.id);
    expect(t.files.has(savedCharacterKey(USER, first.id))).toBe(false);
  });

  it("keeps a character made before saved characters existed as the first saved one", async () => {
    const history = memoryHistory({ currentUrl: "/api/character/x?v=old" });
    const t = setup(history);
    await t.store.write(characterObjectKey(USER), new Uint8Array([7]));
    const view = await t.service.saved();
    expect(view.saved).toHaveLength(1);
    expect(view.activeId).toBe(view.saved[0].id);
    expect(view.capacity).toBe(FREE_CHARACTER_SLOTS);
  });
});
