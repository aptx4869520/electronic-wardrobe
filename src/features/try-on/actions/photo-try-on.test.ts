import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), factory: vi.fn(), limits: vi.fn(), revalidate: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/features/auth/personal-workspace-session", () => ({ getPersonalWorkspaceSession: mocks.session }));
vi.mock("@/features/try-on/server/photo-try-on-service-for", () => ({ photoTryOnServiceFor: mocks.factory }));
vi.mock("@/features/try-on/services/try-on-service", () => ({ limitsFor: mocks.limits }));
// The Pro check reads the tier from the database; here it is the plain limits.
vi.mock("@/features/try-on/server/member-limits", () => ({ tryOnLimitsFor: async (_workspaceId: string, viewer: unknown) => mocks.limits(viewer) }));
import { advancePhotoTryOn, photoTryOnAllowance, startPhotoTryOn } from "@/features/try-on/actions/photo-try-on";

const service = { allowance: vi.fn(), start: vi.fn(), advance: vi.fn() };
const context = { workspaceId: "verified-owner" };
function form() {
  const data = new FormData(); data.set("person", new File([new Uint8Array([1, 2, 3])], "person.jpg"));
  data.set("product", new File([new Uint8Array([4, 5, 6])], "product.jpg")); data.set("garmentIds", "[]"); return data;
}
beforeEach(() => {
  vi.resetAllMocks(); mocks.session.mockResolvedValue({ kind: "authenticated", context, viewer: { uid: "member" } });
  mocks.limits.mockReturnValue({ daily: 3, site: 40 }); mocks.factory.mockReturnValue(service);
  service.start.mockResolvedValue({ status: "processing", id: "job", step: 0, steps: 1 });
  service.allowance.mockResolvedValue({ status: "not-started", remaining: 3, limit: 3 });
  service.advance.mockResolvedValue({ status: "ready", id: "job", imageUrl: "private" });
});
describe("personal-photo action boundary", () => {
  it("shows a finished picture on the Photos page at once, and leaves it alone while one is still working", async () => {
    await startPhotoTryOn(form());
    expect(mocks.revalidate).not.toHaveBeenCalled();
    expect(await advancePhotoTryOn("tryon_00000000-0000-4000-8000-000000000001")).toMatchObject({ status: "ready" });
    expect(mocks.revalidate).toHaveBeenCalledWith("/photos");
  });
  it("requires a verified session before constructing services or accepting photos", async () => {
    for (const kind of ["unauthenticated", "auth-not-configured"]) {
      mocks.session.mockResolvedValue({ kind });
      expect(await startPhotoTryOn(form())).toEqual({ status: "sign-in-required" });
      expect(await photoTryOnAllowance()).toEqual({ status: "sign-in-required" });
    }
    mocks.session.mockResolvedValue({ kind: "workspace-unavailable" });
    expect(await startPhotoTryOn(form())).toEqual({ status: "unavailable" });
    expect(mocks.factory).not.toHaveBeenCalled(); expect(service.start).not.toHaveBeenCalled();
  });
  it("uses the verified workspace and shared limits, forwarding file bytes without remote URLs", async () => {
    await startPhotoTryOn(form());
    expect(mocks.factory).toHaveBeenCalledWith(context, { daily: 3, site: 40 });
    // Not asked for 2k, a studio or a setting photo (ADR 0103): the form carries none.
    expect(service.start).toHaveBeenCalledWith({ person: new Uint8Array([1, 2, 3]), product: new Uint8Array([4, 5, 6]), garmentIds: [], hd: false, studio: null, reference: null });
  });
  it("refuses missing/oversized files and malformed garment identifiers before service start", async () => {
    const missing = form(); missing.delete("person");
    const oversized = form(); oversized.set("person", new File([new Uint8Array(2 * 1024 * 1024 + 1)], "big.jpg"));
    const remote = form(); remote.set("person", "https://arbitrary.test/person.jpg");
    const ids = form(); ids.set("garmentIds", '["foreign"]');
    for (const data of [missing, oversized, remote, ids]) expect((await startPhotoTryOn(data)).status).toBe("invalid-input");
    expect(service.start).not.toHaveBeenCalled();
  });
  it("validates poll identifiers and returns unavailable on service failures", async () => {
    expect(await advancePhotoTryOn("https://other.test/job")).toEqual({ status: "unavailable" });
    expect(service.advance).not.toHaveBeenCalled();
    const id = "tryon_00000000-0000-0000-0000-000000000001";
    await advancePhotoTryOn(id); expect(service.advance).toHaveBeenCalledWith(id);
    service.allowance.mockRejectedValue(new Error("private provider detail"));
    expect(await photoTryOnAllowance()).toEqual({ status: "unavailable" });
  });
});
