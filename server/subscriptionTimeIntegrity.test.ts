import { describe, expect, it } from "vitest";
import { parseStoredUtcTimestamp } from "../shared/utcTimestamp";
import {
  frozenRemainingMilliseconds,
  subscriptionResumePatch,
} from "../backend/services/subscription-freeze.service";
import { planServiceGrant } from "../backend/services/standard-package-entitlements.service";

describe("stored UTC dates and frozen balances", () => {
  it.each([
    "2026-11-16 13:00:00",
    "2026-11-16T13:00:00",
    "2026-11-16T13:00:00Z",
    "2026-11-16T15:00:00+02:00",
  ])("keeps the same UTC instant for %s", value => {
    expect(parseStoredUtcTimestamp(value)).toBe(
      Date.parse("2026-11-16T13:00:00Z")
    );
  });
  it("keeps fractional-day precision where the stored rounded days agree", () => {
    expect(
      frozenRemainingMilliseconds({
        endDate: "2026-11-17 15:00:00",
        pausedAt: "2026-11-16 12:00:00",
        pausedRemainingDays: 2,
      })
    ).toBe(27 * 3_600_000);
  });
  it("preserves an explicitly saved legacy balance after its old expiry", () => {
    const sub = {
      isActive: true,
      isPaused: true,
      isPendingActivation: false,
      startDate: "2026-10-01T00:00:00Z",
      endDate: "2026-11-01T00:00:00Z",
      pausedAt: "2026-11-10T00:00:00Z",
      pausedRemainingDays: 30,
      maxActivationDate: null,
    };
    expect(
      subscriptionResumePatch(sub, new Date("2026-12-01T00:00:00Z"))
    ).toMatchObject({ endDate: "2026-12-31T00:00:00.000Z" });
    expect(
      planServiceGrant({
        current: sub,
        now: "2026-12-01T00:00:00Z",
        days: 15,
        deadline: "2026-10-15T00:00:00Z",
        anchor: sub.startDate,
        ready: true,
        kind: "renewal",
        hasHistory: true,
      })
    ).toMatchObject({
      endDate: "2026-12-25T00:00:00.000Z",
      pausedRemainingDays: 45,
    });
  });
  it("does not invent a day for a zero saved balance", () => {
    expect(
      frozenRemainingMilliseconds({
        endDate: "2026-11-01T00:00:00Z",
        pausedAt: "2026-11-10T00:00:00Z",
        pausedRemainingDays: 0,
      })
    ).toBe(0);
  });
  it("refuses an unknown balance rather than granting or deleting time", () => {
    expect(() =>
      frozenRemainingMilliseconds({
        endDate: "invalid",
        pausedAt: null,
        pausedRemainingDays: null,
      })
    ).toThrow("review");
  });
});
