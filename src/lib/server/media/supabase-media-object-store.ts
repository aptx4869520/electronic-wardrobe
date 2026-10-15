import { StorageClient } from "@supabase/storage-js";
import {
  MediaStoreError,
  MediaStoreNotConfiguredError,
  type MediaObjectStore,
} from "@/lib/server/media/media-object-store";

export const SUPABASE_STORAGE_PROVIDER = "supabase-storage";
export const GARMENT_IMAGES_BUCKET = "garment-images";

export interface SupabaseStorageConfig {
  // Project URL, e.g. https://<ref>.supabase.co or http://127.0.0.1:54321 locally.
  readonly url: string;
  // Service-role or secret key. It bypasses Storage policies, so it stays on the server.
  readonly serviceKey: string;
  readonly bucket: string;
}

export function readSupabaseStorageConfig(
  environment: Readonly<Record<string, string | undefined>> = process.env,
): SupabaseStorageConfig | null {
  const url = environment.SUPABASE_URL?.trim();
  const serviceKey = environment.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceKey) return null;
  return { url: url.replace(/\/+$/, ""), serviceKey, bucket: GARMENT_IMAGES_BUCKET };
}

function fail(action: string, error: unknown): never {
  throw new MediaStoreError(`Storage ${action} failed`, { cause: error });
}

function isNotFound(error: { message?: string; status?: number; statusCode?: string } | null) {
  if (!error) return false;
  return error.status === 404 || error.statusCode === "404" || /not.?found/i.test(error.message ?? "");
}

export function createSupabaseMediaObjectStore(config: SupabaseStorageConfig | null): MediaObjectStore {
  if (!config) throw new MediaStoreNotConfiguredError();
  const bucket = new StorageClient(`${config.url}/storage/v1`, {
    apikey: config.serviceKey,
    Authorization: `Bearer ${config.serviceKey}`,
  }).from(config.bucket);

  return {
    provider: SUPABASE_STORAGE_PROVIDER,

    async createSignedUpload(key) {
      const { data, error } = await bucket.createSignedUploadUrl(key);
      if (error || !data) fail("signed upload", error);
      return { url: data.signedUrl };
    },

    async createSignedReadUrls(keys, expiresInSeconds) {
      const urls = new Map<string, string>();
      if (keys.length === 0) return urls;
      const { data, error } = await bucket.createSignedUrls([...keys], expiresInSeconds);
      if (error || !data) fail("signed read", error);
      for (const entry of data) {
        if (entry.path && entry.signedUrl && !entry.error) urls.set(entry.path, entry.signedUrl);
      }
      return urls;
    },

    async stat(key) {
      const { data, error } = await bucket.info(key);
      if (error) {
        if (isNotFound(error as never)) return null;
        fail("stat", error);
      }
      return {
        byteSize: Number(data.size ?? 0),
        contentType: String(data.contentType ?? ""),
      };
    },

    async read(key) {
      const { data, error } = await bucket.download(key);
      if (error || !data) fail("read", error);
      return new Uint8Array(await data.arrayBuffer());
    },

    async write(key, bytes, contentType) {
      const { error } = await bucket.upload(key, bytes, { contentType, upsert: true, cacheControl: "31536000" });
      if (error) fail("write", error);
    },

    async remove(keys) {
      if (keys.length === 0) return;
      const { error } = await bucket.remove([...keys]);
      if (error) fail("remove", error);
    },
  };
}
