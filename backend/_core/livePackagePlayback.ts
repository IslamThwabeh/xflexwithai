import { SignJWT, jwtVerify } from "jose";
import { ENV } from "./env";
import { CURRENT_TERMS_VERSION } from "../../shared/legal";

const AUDIENCE = "xflex-live-package-recording";

const getSecretKey = () => {
  if (!ENV.jwtSecret) throw new Error("JWT_SECRET is not configured");
  return new TextEncoder().encode(ENV.jwtSecret);
};

export async function generateLiveRecordingPlaybackToken(recordingId: number) {
  return new SignJWT({ kind: "live_package_recording", recordingId, termsVersion: CURRENT_TERMS_VERSION })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("4h")
    .sign(getSecretKey());
}

export async function verifyLiveRecordingPlaybackToken(token: string, recordingId: number) {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), { audience: AUDIENCE, algorithms: ["HS256"] });
    // Minting is protected by the consent gate. Version binding invalidates
    // pre-rollout capabilities without adding SQL reads to media range requests.
    return payload.kind === "live_package_recording" && payload.recordingId === recordingId && payload.termsVersion === CURRENT_TERMS_VERSION;
  } catch {
    return false;
  }
}
