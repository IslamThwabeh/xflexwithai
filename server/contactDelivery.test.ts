import { describe, expect, it, vi } from "vitest";
import { appRouter } from "../backend/routers";
import { sendEmail } from "../backend/_core/email";

vi.mock("../backend/_core/email", async importOriginal => ({
  ...await importOriginal<typeof import("../backend/_core/email")>(),
  sendEmail: vi.fn(),
}));

const caller = appRouter.createCaller({
  req: { headers: {}, method: "POST", path: "/api/trpc/contactSupport" },
  user: null, setCookie() {}, clearCookie() {},
} as never);
const enquiry = { email: "student@example.test", message: "Which course?" };

describe("contact enquiry delivery", () => {
  it("rejects whitespace and long messages before delivery", async () => {
    for (const message of ["      ", "x".repeat(2001)]) {
      await expect(caller.contactSupport({ ...enquiry, message })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("does not confirm a failed or suppressed message", async () => {
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error("private diagnostic"))
      .mockResolvedValueOnce({ skipped: "suppressed", provider: null, attemptedProviders: [] });
    for (let attempt = 0; attempt < 2; attempt++) {
      await expect(caller.contactSupport(enquiry)).rejects.toMatchObject({
        code: "INTERNAL_SERVER_ERROR", message: "Contact request delivery was not confirmed",
      });
    }
  });

  it("confirms an accepted message", async () => {
    vi.mocked(sendEmail).mockResolvedValueOnce({ provider: "mock", attemptedProviders: ["mock"] });
    await expect(caller.contactSupport(enquiry)).resolves.toEqual({ success: true });
  });
});
