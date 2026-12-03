import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("../backend/routers", () => ({ appRouter: {} }));
vi.mock("../backend/_core/context-worker", () => ({ createWorkerContext: vi.fn() }));
vi.mock("../backend/db", () => ({ getDb: vi.fn(), getAdminByEmail: vi.fn(), getUserTermsAcceptanceStatus: vi.fn(), getUserCourseDocumentAccess: vi.fn(), getLivePackageRecordingForUser: vi.fn(), hasAnyRole: vi.fn() }));
import worker from "../backend/_core/worker";
import { createWorkerContext } from "../backend/_core/context-worker";
import * as db from "../backend/db";

const get = vi.fn();
const env = { DB: {}, VIDEOS_BUCKET: { get } } as any;
const request = (path: string, method = "GET") => worker.fetch(new Request(`https://api.xflexacademy.com${path}`, { method, headers: { Origin: "https://xflexacademy.com" } }),env,{} as any);
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(createWorkerContext).mockResolvedValue({ user: { id:7,email:"student@example.com",isStaff:false } } as any);
  vi.mocked(db.getAdminByEmail).mockResolvedValue(null);
  vi.mocked(db.hasAnyRole).mockResolvedValue(false);
  vi.mocked(db.getUserTermsAcceptanceStatus).mockResolvedValue({ requiresAcceptance:true } as any);
});
describe("consent on direct authenticated media routes", () => {
  it.each(["GET","HEAD"])("denies %s document and cookie recording access before reading media", async method => {
    for (const path of ["/api/student-documents/1/view","/api/student-documents/1/download","/api/live-package-recordings/1/stream"]) {
      const response = await request(path,method);
      expect(response.status).toBe(412);
      expect(response.headers.get("cache-control")).toContain("no-store");
    }
    expect(get).not.toHaveBeenCalled();
    expect(db.getUserCourseDocumentAccess).not.toHaveBeenCalled();
    expect(db.getLivePackageRecordingForUser).not.toHaveBeenCalled();
  });
  it("retains the ordinary entitlement check after current consent", async () => {
    vi.mocked(db.getUserTermsAcceptanceStatus).mockResolvedValue({ requiresAcceptance:false } as any);
    vi.mocked(db.getUserCourseDocumentAccess).mockResolvedValue(null);
    expect((await request("/api/student-documents/1/view")).status).toBe(403);
    expect(db.getUserCourseDocumentAccess).toHaveBeenCalledWith(7);
    expect(get).not.toHaveBeenCalled();
  });
  it("fails closed on a status database error", async () => {
    vi.mocked(db.getUserTermsAcceptanceStatus).mockRejectedValue(Error("Synthetic database unavailable"));
    expect((await request("/api/student-documents/1/view")).status).toBe(500);
    expect(get).not.toHaveBeenCalled();
  });
});
