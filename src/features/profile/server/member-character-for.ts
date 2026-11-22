import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { createPostgresPointsAccount } from "@/features/credits/credit-ledger";
import { createPostgresCharacterHistoryRepository } from "@/features/profile/repositories/postgres-character-history-repository";
import { createPostgresProfileRepository } from "@/features/profile/repositories/postgres-profile-repository";
import { pixelateCharacter } from "@/features/profile/server/character-pixels";
import {
  createMemberCharacterService,
  type CharacterJob,
  type CharacterSigner,
  type MemberCharacterService,
} from "@/features/profile/services/member-character";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createReplicatePredictions } from "@/lib/server/media/replicate-predictions";
import { createSupabaseMediaObjectStore, readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";

// Signs character jobs with a key derived from the Storage service key, which only the server holds.
export function characterSigner(secret: string): CharacterSigner {
  const key = createHash("sha256").update(`character-job:${secret}`).digest();
  const mac = (body: string) => createHmac("sha256", key).update(body).digest("base64url");
  return {
    sign(job: CharacterJob) {
      const body = Buffer.from(JSON.stringify(job)).toString("base64url");
      return `${body}.${mac(body)}`;
    },
    verify(token: string) {
      const [body, signature] = token.split(".");
      if (!body || !signature) return null;
      const expected = Buffer.from(mac(body));
      const given = Buffer.from(signature);
      if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
      try {
        return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as CharacterJob;
      } catch {
        return null;
      }
    },
  };
}

// Wires the character for one verified member, or null when Storage or Replicate is not configured.
// `charge`: paid in points (ADR 0082); false for a member the owner lets try on freely.
export function memberCharacterFor(context: AuthorizedPersonalWorkspaceContext, options: { readonly charge?: boolean } = {}): MemberCharacterService | null {
  const token = process.env.REPLICATE_API_TOKEN?.trim();
  const storage = readSupabaseStorageConfig();
  if (!token || !storage) return null;
  return createMemberCharacterService({
    userId: context.appUserId,
    profile: createPostgresProfileRepository(runPostgresTransaction, context.appUserId),
    points: options.charge === false ? null : createPostgresPointsAccount(runPostgresTransaction, context.workspaceId),
    predictions: createReplicatePredictions({ token }),
    store: createSupabaseMediaObjectStore(storage),
    signer: characterSigner(storage.serviceKey),
    pixelate: pixelateCharacter,
    history: createPostgresCharacterHistoryRepository(runPostgresTransaction, context.appUserId),
  });
}
