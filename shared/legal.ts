export const CURRENT_TERMS_VERSION = "v3" as const;

/**
 * Existing, evidenced acceptances remain valid for this rollout. A future
 * legal review can deliberately change this to require the current version.
 */
export type TermsAcceptancePolicy = "any_recorded_version" | "current_version";
export const TERMS_ACCEPTANCE_POLICY: TermsAcceptancePolicy = "any_recorded_version";

/**
 * v3 release transition (2026-11-30). Checkout pages loaded before the v3
 * release still submit "v2", but their Terms/Refund links opened the live
 * /terms and /refund-policy pages, whose wording is archived unchanged as v3.
 * Accept that value until the cutoff so open tabs and the Worker->Pages deploy
 * gap do not fail checkout; orders still record CURRENT_TERMS_VERSION.
 * Not used by the login gate, which takes its version from termsStatus.
 * Safe to delete (with its callers' fallback) after the cutoff.
 */
export const PRE_V3_CHECKOUT_GRACE_UNTIL = "2026-12-10T00:00:00.000Z";

export function isAcceptedCheckoutTermsVersion(
  version: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (version === CURRENT_TERMS_VERSION) return true;
  return version === "v2" && nowMs < Date.parse(PRE_V3_CHECKOUT_GRACE_UNTIL);
}

export const TERMS_ACCEPTANCE_REQUIRED_ERROR = "TERMS_ACCEPTANCE_REQUIRED";
