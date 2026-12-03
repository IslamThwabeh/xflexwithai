import { describe, expect, it } from "vitest";
import {
  CURRENT_TERMS_VERSION,
  isAcceptedCheckoutTermsVersion,
} from "../shared/legal";

describe("v4 checkout requires the exact document version", () => {
  it("always accepts the current version", () => {
    expect(CURRENT_TERMS_VERSION).toBe("v4");
    expect(isAcceptedCheckoutTermsVersion("v4")).toBe(true);
  });

  it("does not relabel pre-release v2 or v3 consent as v4", () => {
    expect(isAcceptedCheckoutTermsVersion("v2")).toBe(false);
    expect(isAcceptedCheckoutTermsVersion("v3")).toBe(false);
  });

  it("rejects missing, older or unknown versions", () => {
    for (const v of [undefined, null, "", "v1", "v5", "V4", " v4"]) {
      expect(isAcceptedCheckoutTermsVersion(v)).toBe(false);
    }
  });
});
