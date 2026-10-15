// Provider-neutral access to stored image bytes (docs/MEDIA_ARCHITECTURE.md). Server only:
// keys and provider details never reach the browser, which receives signed URLs instead.

export interface StoredObjectInfo {
  readonly byteSize: number;
  readonly contentType: string;
}

export interface SignedUpload {
  // A single-use URL the browser PUTs the file to, with its Content-Type header.
  readonly url: string;
}

export interface MediaObjectStore {
  // Recorded on every asset so later providers can coexist (assets.storage_provider).
  readonly provider: string;
  createSignedUpload(key: string): Promise<SignedUpload>;
  // Short-lived read URLs keyed by object key; keys whose object is missing are absent.
  createSignedReadUrls(keys: readonly string[], expiresInSeconds: number): Promise<ReadonlyMap<string, string>>;
  stat(key: string): Promise<StoredObjectInfo | null>;
  read(key: string): Promise<Uint8Array>;
  write(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  // Deleting objects that do not exist succeeds, so cleanup can be retried safely.
  remove(keys: readonly string[]): Promise<void>;
}

export class MediaStoreError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "MediaStoreError";
  }
}

export class MediaStoreNotConfiguredError extends MediaStoreError {
  constructor() {
    super("Media storage is not configured");
    this.name = "MediaStoreNotConfiguredError";
  }
}
