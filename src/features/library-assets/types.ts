import { z } from "zod";
import { STUDIO_IDS } from "@/features/try-on/services/studio-background-ids";
export const ASSET_PREFIX = "library1|";
export const AssetUploadKind = z.enum(["model", "scene", "face", "garment"]);
export type AssetUploadKind = z.infer<typeof AssetUploadKind>;
export type AssetKind = AssetUploadKind | "photo";
export type LibrarySection = "models" | "scenes" | "references";
export const SceneId = z.union([z.enum(["studio:bright", ...STUDIO_IDS.map(id => `studio:${id}` as const)]), z.string().regex(/^tryon_[0-9a-f-]{36}$/)]);
export interface LibraryAsset { readonly id: string; readonly kind: AssetKind; readonly imageUrl: string; readonly createdAt: string; readonly builtIn?: boolean }
export function assetKind(key: string): AssetKind {
  if (key.startsWith(ASSET_PREFIX)) { const kind=AssetUploadKind.safeParse(key.split("|")[1]); if(kind.success)return kind.data; }
  return key.startsWith("photo-tool1|model-create|") ? "model" : "photo";
}
export const assetSection = (key: string): LibrarySection | null => {const kind=assetKind(key);return kind==="model"?"models":kind==="scene"?"scenes":kind==="face"||kind==="garment"?"references":null;};
