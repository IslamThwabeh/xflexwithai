export const CURRENT_TERMS_VERSION = "v4" as const;

/**
 * v4 changes the agreement. Keep historical evidence, but require a new,
 * explicit acceptance before continuing to authenticated customer services.
 */
export type TermsAcceptancePolicy = "any_recorded_version" | "current_version";
export const TERMS_ACCEPTANCE_POLICY: TermsAcceptancePolicy = "current_version";

/**
 * There is no old-tab grace for a substantive policy change. A stale checkout
 * must reload and obtain consent to v4; never relabel v2/v3 consent as v4.
 */
export function isAcceptedCheckoutTermsVersion(
  version: string | null | undefined,
): boolean {
  return version === CURRENT_TERMS_VERSION;
}

export const TERMS_ACCEPTANCE_REQUIRED_ERROR = "TERMS_ACCEPTANCE_REQUIRED";
