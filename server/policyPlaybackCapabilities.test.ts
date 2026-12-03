import { afterEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";
import { generateLiveRecordingPlaybackToken, verifyLiveRecordingPlaybackToken } from "../backend/_core/livePackagePlayback";
import { generateClientGuidePlaybackToken, verifyClientGuidePlaybackToken } from "../backend/_core/clientGuidePlayback";
import { formatLegalAcceptanceTime } from "../frontend/src/lib/legalVersions";
import { formatAcademyDateTime } from "../shared/academyLocale";

const key = "synthetic-policy-capability-test-secret-with-sufficient-length";
afterEach(() => vi.unstubAllEnvs());
describe("version-bound playback capabilities", () => {
  it("accepts current capabilities only for their exact content", async () => {
    vi.stubEnv("JWT_SECRET", key);
    const live = await generateLiveRecordingPlaybackToken(12);
    expect(await verifyLiveRecordingPlaybackToken(live,12)).toBe(true);
    expect(await verifyLiveRecordingPlaybackToken(live,13)).toBe(false);
    const guide = await generateClientGuidePlaybackToken("demo-account",7);
    expect(await verifyClientGuidePlaybackToken(guide,"demo-account")).toBe(true);
    expect(await verifyClientGuidePlaybackToken(guide,"other")).toBe(false);
    expect(await verifyLiveRecordingPlaybackToken(guide,12)).toBe(false);
  });
  it.each([undefined,"v3","v2","v5"])("rejects an earlier or forged version %s without a database read", async termsVersion => {
    vi.stubEnv("JWT_SECRET",key);
    const secret = new TextEncoder().encode(key);
    const live = await new SignJWT({ kind: "live_package_recording", recordingId: 12, termsVersion }).setProtectedHeader({ alg:"HS256" }).setAudience("xflex-live-package-recording").setExpirationTime("4h").sign(secret);
    const guide = await new SignJWT({ kind:"client_guide",slug:"demo-account",termsVersion }).setProtectedHeader({ alg:"HS256" }).setSubject("7").setAudience("xflex-client-guide").setExpirationTime("2h").sign(secret);
    expect(await verifyLiveRecordingPlaybackToken(live,12)).toBe(false);
    expect(await verifyClientGuidePlaybackToken(guide,"demo-account")).toBe(false);
  });
  it("displays stored UTC acceptance times in Palestine, including legacy SQLite values", () => {
    for (const language of ["ar","en"] as const) {
      expect(formatLegalAcceptanceTime("2026-12-03 10:00:00",language)).toBe(formatAcademyDateTime("2026-12-03T10:00:00Z",language));
      expect(formatLegalAcceptanceTime("2026-07-03T10:00:00Z",language)).toBe(formatAcademyDateTime("2026-07-03T10:00:00Z",language));
    }
    expect(formatLegalAcceptanceTime("invalid","en")).toBe("—");
    expect(formatLegalAcceptanceTime(null,"ar")).toBe("—");
  });
});
