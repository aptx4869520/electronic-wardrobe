import { z } from "zod";
export const CollectionId = z.string().regex(/^collection_[0-9a-f-]{36}$/);
export const MediaId = z.string().regex(/^tryon_[0-9a-f-]{36}$/);
export const CollectionName = z.string().trim().min(1).max(60);
export type MediaFilter = "all" | "photos" | "videos";
export interface MediaCollection { readonly id: string; readonly name: string; readonly mediaIds: readonly string[]; readonly photoCount: number; readonly videoCount: number }
export const collectionHref = (media: MediaFilter, id?: string) => `/photos?view=collections&media=${media}${id ? `&collection=${encodeURIComponent(id)}` : ""}`;
