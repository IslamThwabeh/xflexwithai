import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { paidOrderReviewDatabase } from "./fixtures/paidOrderReviewDatabase";
vi.mock("../backend/db", async () => ({
  ...(await vi.importActual<typeof import("../backend/db")>("../backend/db")),
  getDb: vi.fn(),
  getAdminByEmail: vi.fn(),
  hasAnyRole: vi.fn(),
  isFinanceOwnerAdmin: vi.fn(),
}));
import * as db from "../backend/db";
import { appRouter } from "../backend/routers";
let client: any,
  admin = false;
const input = {
  orderId: 52,
  linkedOrderId: 53,
  mode: "transfer" as const,
  actualPaidMinor: 35000,
  effectiveDate: "2026-11-29",
  paidAt: "2026-11-21T10:00:00.000Z",
  comment: "Verified the original upgrade payment",
};
const caller = () =>
  appRouter.createCaller({
    user: { id: 7, email: "staff@example.test", isStaff: true },
    req: { headers: {}, method: "POST", path: "/api/trpc/test" },
    setCookie() {},
    clearCookie() {},
  } as any);
beforeEach(async () => {
  vi.clearAllMocks();
  admin = false;
  client = await paidOrderReviewDatabase();
  vi.mocked(db.getDb).mockResolvedValue({ $client: client } as any);
  vi.mocked(db.getAdminByEmail).mockImplementation(async () =>
    admin ? ({ id: 2, email: "admin@example.test" } as any) : null
  );
  vi.mocked(db.isFinanceOwnerAdmin).mockResolvedValue(false);
  vi.mocked(db.hasAnyRole).mockImplementation(async (_id, roles) =>
    roles.includes("support")
  );
});
afterEach(() => client?.close());
it("lets Support request cancellation, but denies paid preview and finalization", async () => {
  await expect(
    caller().orders.requestCancellation({ orderId: 52, comment: input.comment })
  ).resolves.toMatchObject({ order_id: 52, status: "pending" });
  expect((await caller().orders.cancellationRequests({})).items).toHaveLength(
    1
  );
  await expect(
    caller().orders.paidCancellationReview(input)
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(
    caller().orders.cancelPaid({
      ...input,
      version: "a".repeat(64),
      confirmed: true,
    })
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  expect(
    await client
      .prepare("SELECT count(*) FROM order_paid_cancellations")
      .first("count(*)")
  ).toBe(0);
});
it("lets an admin cancel directly with a comment without requiring finance ownership in an open month", async () => {
  admin = true;
  const review = await caller().orders.paidCancellationReview(input);
  await expect(
    caller().orders.cancelPaid({
      ...input,
      version: review.version,
      confirmed: true,
    })
  ).resolves.toMatchObject({ orderId: 52, idempotent: false });
  expect(
    await client
      .prepare("SELECT actor_admin_id FROM order_paid_cancellations")
      .first("actor_admin_id")
  ).toBe(2);
});
it("keeps approval previews read-only and rejects an omitted cancellation comment", async () => {
  await caller().orders.approvalReview({ orderId: 53 });
  expect(
    await client
      .prepare("SELECT count(*) FROM order_review_checks")
      .first("count(*)")
  ).toBe(0);
  admin = true;
  await expect(
    caller().orders.paidCancellationReview({ ...input, comment: "" })
  ).rejects.toMatchObject({ code: "BAD_REQUEST" });
});
