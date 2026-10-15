import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { createSupabaseMediaObjectStore } from "@/lib/server/media/supabase-media-object-store";

// Runs against the local Supabase Storage only; skipped without TEST_SUPABASE_URL and
// TEST_SUPABASE_SERVICE_ROLE_KEY (the local stack's default secret key from `supabase status`).
const url = process.env.TEST_SUPABASE_URL;
const serviceKey = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY;

if (url && new URL(url).host !== "127.0.0.1:54321") {
  throw new Error("TEST_SUPABASE_URL must target the local Supabase stack at 127.0.0.1:54321");
}

const describeStorage = url && serviceKey ? describe : describe.skip;
const prefix = `tests/${randomUUID()}`;
const PNG_1X1 = Uint8Array.from(Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
));

describeStorage("Supabase media object store (local)", () => {
  // describe.skip still runs this body, so only build the store when the stack is configured.
  const store = url && serviceKey
    ? createSupabaseMediaObjectStore({ url, serviceKey, bucket: "garment-images" })
    : (null as never);
  const written: string[] = [];

  afterAll(async () => {
    await store.remove(written);
  });

  it("accepts a browser-style PUT to a signed upload URL, then reports and serves the object", async () => {
    const key = `${prefix}/source.png`;
    written.push(key);
    const { url: uploadUrl } = await store.createSignedUpload(key);

    const response = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "content-type": "image/png" },
      body: PNG_1X1,
    });
    expect(response.ok).toBe(true);

    expect(await store.stat(key)).toEqual({ byteSize: PNG_1X1.byteLength, contentType: "image/png" });
    expect(await store.read(key)).toEqual(PNG_1X1);

    const urls = await store.createSignedReadUrls([key], 60);
    const read = await fetch(urls.get(key) as string);
    expect(read.status).toBe(200);
    expect(new Uint8Array(await read.arrayBuffer())).toEqual(PNG_1X1);
  });

  it("signed upload URLs are single-target: a second upload to the same key is rejected", async () => {
    const key = `${prefix}/once.png`;
    written.push(key);
    const { url: uploadUrl } = await store.createSignedUpload(key);
    const put = () => fetch(uploadUrl, { method: "PUT", headers: { "content-type": "image/png" }, body: PNG_1X1 });

    expect((await put()).ok).toBe(true);
    expect((await put()).ok).toBe(false);
  });

  it("rejects file types outside the bucket allowlist", async () => {
    const key = `${prefix}/note.txt`;
    const { url: uploadUrl } = await store.createSignedUpload(key);
    const response = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "content-type": "text/plain" },
      body: "not an image",
    });
    expect(response.ok).toBe(false);
    expect(await store.stat(key)).toBeNull();
  });

  it("writes server-side objects, removes idempotently, and reports missing objects as null", async () => {
    const key = `${prefix}/display.png`;
    await store.write(key, PNG_1X1, "image/png");
    expect((await store.stat(key))?.byteSize).toBe(PNG_1X1.byteLength);

    await store.remove([key]);
    await store.remove([key]);
    expect(await store.stat(key)).toBeNull();
    expect((await store.createSignedReadUrls([key], 60)).has(key)).toBe(false);
  });

  it("is private: the public object URL does not serve the file", async () => {
    const key = `${prefix}/private.png`;
    written.push(key);
    await store.write(key, PNG_1X1, "image/png");
    const response = await fetch(`${url}/storage/v1/object/public/garment-images/${key}`);
    expect(response.ok).toBe(false);
  });
});
