import { randomUUID } from "node:crypto";
import type { TransactionRunner, SqlTransaction } from "@/lib/server/database/transaction";
import { RepositoryValidationError } from "@/lib/errors/repository-error";
import { CollectionId, CollectionName, MediaId, type MediaCollection } from "./types";
export const MAX_COLLECTIONS = 100;
export const MAX_COLLECTION_ITEMS = 500;
export interface CollectionMediaRow { id: string; look_key: string; storage_key: string; updated_at: Date; garment_ids: string[] | null }
// Retired/unfinished pictures never appear, including rows kept for billing history.
const active = "m.status = 'ready' and not starts_with(m.look_key, 'retired:') and starts_with(m.storage_key, 'workspaces/' || m.workspace_id || '/')";
export function createCollectionRepository(run: TransactionRunner, workspaceId: string) {
  async function own(tx: SqlTransaction, id: string) {
    if (!CollectionId.safeParse(id).success) throw new RepositoryValidationError("Unknown collection");
    const r = await tx.query("select 1 from public.media_collections where workspace_id=$1 and id=$2 for update", [workspaceId,id]);
    if (!r.rowCount) throw new RepositoryValidationError("Unknown collection");
  }
  return {
    async list(): Promise<readonly MediaCollection[]> {
      return run(async tx => {
        const lists = await tx.query<{id:string;name:string}>("select id,name from public.media_collections where workspace_id=$1 order by created_at desc,id",[workspaceId]);
        const items = await tx.query<{collection_id:string;id:string;video:boolean}>(`select i.collection_id,m.id,starts_with(m.look_key,'video1|') as video from public.media_collection_items i join public.try_on_looks m on m.id=i.media_id and m.workspace_id=i.workspace_id where i.workspace_id=$1 and ${active} order by i.added_at,m.id`,[workspaceId]);
        return lists.rows.map(l => { const rows=items.rows.filter(i=>i.collection_id===l.id);return {...l,mediaIds:rows.map(i=>i.id),photoCount:rows.filter(i=>!i.video).length,videoCount:rows.filter(i=>i.video).length}; });
      });
    },
    async create(name: string): Promise<string> {
      const parsed=CollectionName.safeParse(name);if(!parsed.success)throw new RepositoryValidationError("Invalid name");
      return run(async tx => {
        await tx.query("select id from public.workspaces where id=$1 for update",[workspaceId]);
        const count=await tx.query<{count:string}>("select count(*) from public.media_collections where workspace_id=$1",[workspaceId]);
        if(Number(count.rows[0].count)>=MAX_COLLECTIONS)throw new RepositoryValidationError("Collection limit reached");
        const id=`collection_${randomUUID()}`;
        await tx.query("insert into public.media_collections(id,workspace_id,name) values($1,$2,$3)",[id,workspaceId,parsed.data]);return id;
      });
    },
    async rename(id: string,name: string) {
      const parsed=CollectionName.safeParse(name);if(!parsed.success)throw new RepositoryValidationError("Invalid name");
      await run(async tx=>{await own(tx,id);await tx.query("update public.media_collections set name=$3,updated_at=now() where workspace_id=$1 and id=$2",[workspaceId,id,parsed.data]);});
    },
    async remove(id: string) {
      await run(async tx=>{await own(tx,id);await tx.query("delete from public.media_collections where workspace_id=$1 and id=$2",[workspaceId,id]);});
    },
    async setItem(id: string, mediaId: string, included: boolean) {
      if(!MediaId.safeParse(mediaId).success)throw new RepositoryValidationError("Unknown media");
      await run(async tx=>{
        await own(tx,id);
        if(included) {
          // Serialize with retirement: a deleted picture cannot be added back by a stale request.
          const media=await tx.query(`select m.id from public.try_on_looks m where m.workspace_id=$1 and m.id=$2 and ${active} for update`,[workspaceId,mediaId]);
          if(!media.rowCount)throw new RepositoryValidationError("Unknown media");
          const exists=await tx.query("select 1 from public.media_collection_items where workspace_id=$1 and collection_id=$2 and media_id=$3",[workspaceId,id,mediaId]);
          if(exists.rowCount)return;
          const count=await tx.query<{count:string}>("select count(*) from public.media_collection_items where workspace_id=$1 and collection_id=$2",[workspaceId,id]);
          if(Number(count.rows[0].count)>=MAX_COLLECTION_ITEMS)throw new RepositoryValidationError("Collection item limit reached");
          await tx.query("insert into public.media_collection_items(workspace_id,collection_id,media_id) values($1,$2,$3) on conflict do nothing",[workspaceId,id,mediaId]);
        } else await tx.query("delete from public.media_collection_items where workspace_id=$1 and collection_id=$2 and media_id=$3",[workspaceId,id,mediaId]);
        await tx.query("update public.media_collections set updated_at=now() where workspace_id=$1 and id=$2",[workspaceId,id]);
      });
    },
    async media(id: string): Promise<readonly CollectionMediaRow[]> {
      return run(async tx=>{
        await own(tx,id);
        const r=await tx.query<CollectionMediaRow>(`select m.id,m.look_key,m.storage_key,m.updated_at,m.garment_ids from public.media_collection_items i join public.try_on_looks m on m.id=i.media_id and m.workspace_id=i.workspace_id where i.workspace_id=$1 and i.collection_id=$2 and ${active} order by i.added_at desc,m.id`,[workspaceId,id]);return r.rows;
      });
    },
    async findMedia(id: string): Promise<CollectionMediaRow|null> {
      if(!MediaId.safeParse(id).success)return null;
      return run(async tx=>{const r=await tx.query<CollectionMediaRow>(`select m.id,m.look_key,m.storage_key,m.updated_at,m.garment_ids from public.try_on_looks m where m.workspace_id=$1 and m.id=$2 and ${active}`,[workspaceId,id]);return r.rows[0]??null;});
    },
  };
}
