import { randomUUID } from "node:crypto";
import type { AuthorizedPersonalWorkspaceContext } from "@/features/auth/services/bootstrap-personal-workspace";
import { GARMENT_CATEGORIES } from "@/features/garments/constants";
import type { GarmentCategory } from "@/features/garments/types";
import { RepositoryValidationError } from "@/lib/errors/repository-error";
import type { TransactionRunner } from "@/lib/server/database/transaction";

// The member's own wishes (ADR 0099): things to buy, written down like a piece, with where to buy
// them. Beside friends' saved pieces on Closet → Wishlist. Always inside the member's own workspace.

export interface Wish {
  readonly id: string;
  readonly name: string;
  readonly category: GarmentCategory | null;
  readonly brand: string | null;
  readonly price: number | null;
  readonly url: string | null;
  readonly note: string | null;
  // /api/wish-image/<id>?v=…, or null without a picture (owner, 2026-11-23).
  readonly imageUrl: string | null;
  // When it was written down, in UTC (ISO 8601).
  readonly createdAt: string;
}

export type WishInput = Omit<Wish, "id" | "imageUrl" | "createdAt">;

const CREATED_AT = `to_char(created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "createdAt"`;
const WISH_ID = /^wish_[0-9a-f-]{36}$/;
export const MAX_WISHES = 200;

// Tidies and checks what the member wrote; throws RepositoryValidationError when it cannot be kept.
export function cleanWish(input: Partial<Record<keyof WishInput, unknown>>): WishInput {
  const text = (value: unknown, max: number) => {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") throw new RepositoryValidationError("Not text");
    const trimmed = value.trim();
    if (trimmed.length > max) throw new RepositoryValidationError("Too long");
    return trimmed || null;
  };
  const name = text(input.name, 120);
  if (!name) throw new RepositoryValidationError("A wish needs a name");
  const category = input.category === undefined || input.category === null || input.category === "" ? null : input.category;
  if (category !== null && !GARMENT_CATEGORIES.includes(category as GarmentCategory)) throw new RepositoryValidationError("Unknown category");
  const rawPrice = input.price === undefined || input.price === null || input.price === "" ? null : Number(input.price);
  if (rawPrice !== null && (!Number.isInteger(rawPrice) || rawPrice < 0 || rawPrice > 10_000_000)) throw new RepositoryValidationError("Price");
  const url = text(input.url, 500);
  if (url !== null) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new RepositoryValidationError("Not a web address");
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") throw new RepositoryValidationError("Not a web address");
  }
  return { name, category: category as GarmentCategory | null, brand: text(input.brand, 80), price: rawPrice, url, note: text(input.note, 280) };
}

export function createPostgresWishRepository(
  runTransaction: TransactionRunner,
  context: Pick<AuthorizedPersonalWorkspaceContext, "workspaceId">,
) {
  const { workspaceId } = context;
  return {
    async list(): Promise<readonly Wish[]> {
      return runTransaction(async (transaction) => {
        const result = await transaction.query<Wish>(
          `select id, name, category, brand, price, url, note, image_url as "imageUrl", ${CREATED_AT} from public.wishes
            where workspace_id = $1 order by created_at desc`,
          [workspaceId],
        );
        return result.rows;
      });
    },

    async get(id: string): Promise<Wish | null> {
      if (!WISH_ID.test(id)) return null;
      return runTransaction(async (transaction) => {
        const result = await transaction.query<Wish>(
          `select id, name, category, brand, price, url, note, image_url as "imageUrl", ${CREATED_AT} from public.wishes where id = $1 and workspace_id = $2`,
          [id, workspaceId],
        );
        return result.rows[0] ?? null;
      });
    },

    async add(input: WishInput): Promise<Wish> {
      const wish = cleanWish(input);
      const id = `wish_${randomUUID()}`;
      return runTransaction(async (transaction) => {
        await transaction.query("select id from public.workspaces where id = $1 for update", [workspaceId]);
        const count = await transaction.query<{ count: string }>("select count(*) from public.wishes where workspace_id = $1", [workspaceId]);
        if (Number(count.rows[0]?.count ?? 0) >= MAX_WISHES) throw new RepositoryValidationError("Too many wishes");
        const added = await transaction.query<Pick<Wish, "createdAt">>(
          `insert into public.wishes (id, workspace_id, name, category, brand, price, url, note)
           values ($1, $2, $3, $4, $5, $6, $7, $8) returning ${CREATED_AT}`,
          [id, workspaceId, wish.name, wish.category, wish.brand, wish.price, wish.url, wish.note],
        );
        return { id, ...wish, imageUrl: null, createdAt: added.rows[0].createdAt };
      });
    },

    // Points the wish at its picture's address (or none). False when the wish is not this member's.
    async setImageUrl(id: string, imageUrl: string | null): Promise<boolean> {
      if (!WISH_ID.test(id)) return false;
      return runTransaction(async (transaction) => {
        const result = await transaction.query("update public.wishes set image_url = $3 where id = $1 and workspace_id = $2", [id, workspaceId, imageUrl]);
        return (result.rowCount ?? 0) > 0;
      });
    },

    // False when there was nothing to remove.
    async remove(id: string): Promise<boolean> {
      if (!WISH_ID.test(id)) return false;
      return runTransaction(async (transaction) => {
        const result = await transaction.query("delete from public.wishes where id = $1 and workspace_id = $2", [id, workspaceId]);
        return (result.rowCount ?? 0) > 0;
      });
    },
  };
}

export type WishRepository = ReturnType<typeof createPostgresWishRepository>;
