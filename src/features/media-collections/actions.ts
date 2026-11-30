"use server";
import { revalidatePath } from "next/cache";
import { getLocale } from "@/i18n/server";
import { RepositoryValidationError } from "@/lib/errors/repository-error";
import { memberCollections,signCollectionMedia } from "./server";
import { CollectionId,CollectionName,MediaId } from "./types";
import { collectionWords } from "./words";
export type CollectionResult = {ok:true;id?:string}|{ok:false;message:string};
async function change(work:(repo:NonNullable<Awaited<ReturnType<typeof memberCollections>>>)=>Promise<string|void>):Promise<CollectionResult> {
  const t=collectionWords(await getLocale());
  try {const repo=await memberCollections();if(!repo)return {ok:false,message:t.signIn};const id=await work(repo);revalidatePath("/photos");return {ok:true,...(id?{id}:{})};}
  catch(error){return {ok:false,message:error instanceof RepositoryValidationError||(error as {code?:string})?.code==="23505"?t.invalid:t.unavailable};}
}
export async function listCollections(){try {return await (await memberCollections())?.list()??null;}catch{return null;}}
export async function createCollection(name:unknown):Promise<CollectionResult>{const p=CollectionName.safeParse(name);return change(repo=>{if(!p.success)throw new RepositoryValidationError("Invalid name");return repo.create(p.data);});}
export async function renameCollection(id:unknown,name:unknown):Promise<CollectionResult>{return change(async repo=>{const a=CollectionId.safeParse(id),b=CollectionName.safeParse(name);if(!a.success||!b.success)throw new RepositoryValidationError("Invalid input");await repo.rename(a.data,b.data);});}
export async function deleteCollection(id:unknown):Promise<CollectionResult>{return change(async repo=>{const p=CollectionId.safeParse(id);if(!p.success)throw new RepositoryValidationError("Invalid input");await repo.remove(p.data);});}
export async function setCollectionItem(id:unknown,mediaId:unknown,included:unknown):Promise<CollectionResult>{return change(async repo=>{const a=CollectionId.safeParse(id),b=MediaId.safeParse(mediaId);if(!a.success||!b.success||typeof included!=="boolean")throw new RepositoryValidationError("Invalid input");await repo.setItem(a.data,b.data,included);});}
export async function savedMediaUrl(id:unknown):Promise<string|null>{
  if(!MediaId.safeParse(id).success)return null;
  try{const repo=await memberCollections();const row=repo?await repo.findMedia(id as string):null;if(!row)return null;const media=await signCollectionMedia([row]);return media.photos[0]?.imageUrl??media.videos[0]?.videoUrl??null;}catch{return null;}
}
