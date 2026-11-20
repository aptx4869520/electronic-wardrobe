import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import type { PointsAccount } from "@/features/credits/credit-ledger";
import { POINT_COST } from "@/features/credits/pricing";
import { CHARACTER_MODEL, CHARACTER_PROMPT } from "@/features/profile/character-style";
import type { ProfileRepository } from "@/features/profile/repositories/postgres-profile-repository";
import type { MediaObjectStore } from "@/lib/server/media/media-object-store";
import type { ReplicatePredictions } from "@/lib/server/media/replicate-predictions";

// A member's pixel character (ADR 0092): their photo goes to nano-banana once, the answer is cleaned
// into a sprite and kept; the photo is not. Start, then ask again until ready, with a signed job.

export const CHARACTER_PHOTO_EDGE = 1024;
// The browser shrinks a photo before sending it; this only stops what did not come from that.
export const MAX_CHARACTER_UPLOAD_BYTES = 900_000;
// A job is good this long; nano-banana answers in under a minute.
export const CHARACTER_JOB_MS = 15 * 60 * 1000;
const MAX_INPUT_PIXELS = 40_000_000;

export const characterObjectKey = (appUserId: string) => `characters/${appUserId}.png`;
export const characterAddress = (appUserId: string, bytes: Uint8Array) =>
  `/api/character/${appUserId}?v=${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}`;

export interface CharacterJob {
  readonly userId: string;
  readonly predictionId: string;
  // How the run was paid, so a run that does not finish gives it back.
  readonly paid: "free" | "points" | "none";
  readonly charge?: string;
  readonly issuedAt: number;
}

export interface CharacterSigner {
  sign(job: CharacterJob): string;
  verify(token: string): CharacterJob | null;
}

export type CharacterView =
  | { readonly status: "working"; readonly token: string }
  | { readonly status: "ready"; readonly url: string }
  | { readonly status: "failed" }
  | { readonly status: "points-short"; readonly cost: number; readonly balance: number }
  | { readonly status: "not-a-photo" }
  | { readonly status: "not-found" };

export interface MemberCharacterDependencies {
  readonly userId: string;
  readonly profile: Pick<ProfileRepository, "setCharacterUrl" | "claimFreeCharacter" | "releaseFreeCharacter">;
  // Null for a member the owner lets try on freely.
  readonly points: PointsAccount | null;
  readonly predictions: ReplicatePredictions;
  readonly store: Pick<MediaObjectStore, "write" | "remove">;
  readonly signer: CharacterSigner;
  readonly pixelate: (bytes: Uint8Array) => Promise<Uint8Array | null>;
  readonly now?: () => number;
}

// The photo upright, at most 1024 px, on white, as a JPEG with nothing else carried over.
export async function prepareCharacterPhoto(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize(CHARACTER_PHOTO_EDGE, CHARACTER_PHOTO_EDGE, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 90 })
      .toBuffer());
  } catch {
    return null;
  }
}

export function createMemberCharacterService(d: MemberCharacterDependencies) {
  const now = d.now ?? Date.now;

  async function giveBack(job: Pick<CharacterJob, "paid" | "charge">): Promise<void> {
    try {
      if (job.paid === "free") await d.profile.releaseFreeCharacter();
      if (job.paid === "points" && job.charge && d.points) await d.points.refund(job.charge);
    } catch (error) {
      console.warn("Character run could not be given back:", (error as Error)?.message);
    }
  }

  return {
    async start(photo: Uint8Array): Promise<CharacterView> {
      const prepared = await prepareCharacterPhoto(photo);
      if (!prepared) return { status: "not-a-photo" };
      let paid: CharacterJob["paid"] = "none";
      let charge: string | undefined;
      if (d.points) {
        if (await d.profile.claimFreeCharacter()) paid = "free";
        else {
          charge = `character:${randomUUID()}`;
          const spent = await d.points.spend(POINT_COST.character, charge);
          if (!spent.ok) return { status: "points-short", cost: POINT_COST.character, balance: spent.balance };
          paid = "points";
        }
      }
      try {
        const predictionId = await d.predictions.start({
          model: CHARACTER_MODEL,
          input: {
            prompt: CHARACTER_PROMPT,
            image_input: [`data:image/jpeg;base64,${Buffer.from(prepared).toString("base64")}`],
            aspect_ratio: "2:3",
            output_format: "png",
          },
        });
        return { status: "working", token: d.signer.sign({ userId: d.userId, predictionId, paid, ...(charge ? { charge } : {}), issuedAt: now() }) };
      } catch (error) {
        console.warn("Character run could not start:", (error as Error)?.message);
        await giveBack({ paid, charge });
        return { status: "failed" };
      }
    },

    // Moves the run on; safe to call again while it is working.
    async advance(token: string): Promise<CharacterView> {
      const job = d.signer.verify(token);
      if (!job || job.userId !== d.userId || now() - job.issuedAt > CHARACTER_JOB_MS) return { status: "not-found" };
      const state = await d.predictions.check(job.predictionId);
      if (state.status === "running") return { status: "working", token };
      if (state.status === "failed") {
        await giveBack(job);
        return { status: "failed" };
      }
      const sprite = await d.pixelate(await d.predictions.download(state.output));
      if (!sprite) {
        await giveBack(job);
        return { status: "failed" };
      }
      await d.store.write(characterObjectKey(d.userId), sprite, "image/png");
      const url = characterAddress(d.userId, sprite);
      await d.profile.setCharacterUrl(url);
      return { status: "ready", url };
    },

    async remove(): Promise<void> {
      await d.profile.setCharacterUrl(null);
      await d.store.remove([characterObjectKey(d.userId)]);
    },
  };
}

export type MemberCharacterService = ReturnType<typeof createMemberCharacterService>;
