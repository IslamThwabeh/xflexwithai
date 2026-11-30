import { describe, expect, it } from "vitest";
import {
  CURRENT_TERMS_VERSION,
  PRE_V3_CHECKOUT_GRACE_UNTIL,
  isAcceptedCheckoutTermsVersion,
} from "../shared/legal";

const cutoff = Date.parse(PRE_V3_CHECKOUT_GRACE_UNTIL);

describe("v3 checkout terms-version grace", () => {
  it("always accepts the current version", () => {
    expect(CURRENT_TERMS_VERSION).toBe("v3");
    expect(isAcceptedCheckoutTermsVersion("v3", cutoff + 86_400_000)).toBe(true);
  });

  it("accepts v2 from pre-release pages only before the cutoff", () => {
    expect(isAcceptedCheckoutTermsVersion("v2", cutoff - 1)).toBe(true);
    expect(isAcceptedCheckoutTermsVersion("v2", cutoff)).toBe(false);
  });

  it("rejects missing, older or unknown versions", () => {
    for (const v of [undefined, null, "", "v1", "v4", "V2", " v2"]) {
      expect(isAcceptedCheckoutTermsVersion(v, cutoff - 1)).toBe(false);
    }
  });
});
