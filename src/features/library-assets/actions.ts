"use server";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { revalidatePath } from "next/cache";
import { getPersonalWorkspaceSession } from "@/features/auth/personal-workspace-session";
import { tryOnLimitsFor } from "@/features/try-on/server/member-limits";
import { createPostgresTryOnRepository } from "@/features/try-on/repositories/postgres-try-on-repository";
import { runPostgresTransaction } from "@/lib/server/database/postgres";
import { createSupabaseMediaObjectStore,readSupabaseStorageConfig } from "@/lib/server/media/supabase-media-object-store";
import { KEPT_PHOTO_PREFIXES } from "@/features/try-on/photo-prefixes";
import { studioReference } from "@/features/try-on/services/studio-backgrounds";
import { whiteStudioReference } from "@/features/try-on/services/white-studio-reference";
import { STUDIO_IDS } from "@/features/try-on/services/studio-background-ids";
import { ASSET_PREFIX, AssetUploadKind, assetKind, type AssetKind, type LibraryAsset } from "./types";
async function member(){const session=await getPersonalWorkspaceSession();if(session.kind!=="authenticated")return null;const config=readSupabaseStorageConfig();if(!config)return null;return {workspaceId:session.context.workspaceId,limits:await tryOnLimitsFor(session.context.workspaceId,session.viewer),records:createPostgresTryOnRepository(runPostgresTransaction,session.context.workspaceId),store:createSupabaseMediaObjectStore(config)};}
export async function listLibraryAssets(kinds:readonly AssetKind[]):Promise<readonly LibraryAsset[]|null>{
 try {if(!Array.isArray(kinds)||!kinds.every(k=>["model","scene","face","garment","photo"].includes(k)))return null;const m=await member();if(!m)return null;
 const rows=(await m.records.listReadyByPrefix(KEPT_PHOTO_PREFIXES,200)).filter(r=>r.storageKey?.startsWith(`workspaces/${m.workspaceId}/`)&&kinds.includes(assetKind(r.lookKey)));
 const urls=await m.store.createSignedReadUrls(rows.map(r=>r.storageKey!),3600);
 const assets:LibraryAsset[]=rows.flatMap(r=>{const imageUrl=urls.get(r.storageKey!);return imageUrl?[{id:r.id,kind:assetKind(r.lookKey),imageUrl,createdAt:r.updatedAt.toISOString()}]:[];});
 if(kinds.includes("scene"))for(const id of ["bright",...STUDIO_IDS] as const){const bytes=id==="soft-white"?await whiteStudioReference():await studioReference(id);assets.push({id:`studio:${id}`,kind:"scene",imageUrl:`data:image/jpeg;base64,${Buffer.from(bytes).toString("base64")}`,createdAt:"",builtIn:true});}
 return assets;
 }catch{return null;}
}
export async function keepLibraryAsset(form:FormData):Promise<LibraryAsset|null>{
 try {const parsed=AssetUploadKind.safeParse(form.get("kind")),file=form.get("photo");if(!parsed.success||!(file instanceof File)||!file.size||file.size>2*1024*1024)return null;const m=await member();if(!m?.limits.hd)return null;
 const bytes=new Uint8Array(await sharp(new Uint8Array(await file.arrayBuffer()),{limitInputPixels:25_000_000}).rotate().flatten({background:"#ffffff"}).resize({width:2048,height:2048,fit:"inside",withoutEnlargement:true}).jpeg({quality:92}).toBuffer());
 const hash=createHash("sha256").update(bytes).digest("hex"),claim=await m.records.claim(`${ASSET_PREFIX}${parsed.data}|${hash}`,{member:Infinity,site:Infinity},new Date(0));if(claim.kind!=="claimed"&&claim.kind!=="existing")return null;const row=claim.record;
 let key=row.storageKey;if(claim.kind==="claimed"){key=`workspaces/${m.workspaceId}/try-on/${row.id}/photo/result.jpg`;try {await m.store.write(key,bytes,"image/jpeg");await m.records.advance(row.id,null,{step:1,predictionId:null,storageKey:key,status:"ready"});}catch{await m.records.advance(row.id,null,{step:0,predictionId:null,storageKey:null,status:"failed"});return null;}}
 if(!key?.startsWith(`workspaces/${m.workspaceId}/`))return null;const imageUrl=(await m.store.createSignedReadUrls([key],3600)).get(key);if(!imageUrl)return null;revalidatePath("/photos");return {id:row.id,kind:parsed.data,imageUrl,createdAt:new Date().toISOString()};
 }catch{return null;}
}
export async function removeLibraryAsset(id:unknown):Promise<boolean>{
 try {if(typeof id!=="string"||!/^tryon_[0-9a-f-]{36}$/.test(id))return false;const m=await member();if(!m)return false;const row=await m.records.getById(id);if(!row||row.status!=="ready"||!row.lookKey.startsWith(ASSET_PREFIX))return false;const key=await m.records.retire(row.lookKey);if(key?.startsWith(`workspaces/${m.workspaceId}/`))await m.store.remove([key]);revalidatePath("/photos");return true;}catch{return false;}
}
