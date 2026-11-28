/** Shared verbatim prompt for runtime and synthetic model evaluation. */
export function getBrokerProofPrompt(
  step: string,
  brokerName: string,
  amountLabel: string
) {
  const prompts: Record<string, string> = {
    open_account: `You are verifying a broker onboarding proof image. The student claims they opened and verified a real trading account with ${brokerName}.

Analyze this image and determine if it is a legitimate proof of account opening AND verification. Look for:
- Email confirmation from ${brokerName} or another official broker message tied to the selected broker
- Account number or client ID visible
- Mention of account creation, linking, registration, or verification
- Verification status showing "verified", "approved", or "fully verified"
- Identity verification confirmation
- Official ${brokerName} branding, letterhead, or account portal UI

Return a JSON object with exactly these fields:
{"confidence": 0.0 to 1.0, "reason": "brief explanation"}

confidence should be >= 0.9 if the image clearly shows a broker account opening or verification confirmation.
confidence should be < 0.5 if the image is unrelated, blurry, or suspicious.
Respond ONLY with the JSON object, nothing else.`,

    deposit: `You are verifying a broker onboarding proof image. The student claims they deposited at least ${amountLabel} into their ${brokerName} trading account.

Analyze this image and determine if it shows proof of a deposit. Look for:
- Transaction history showing a deposit into ${brokerName}
- Deposit confirmation email or account funding confirmation
- Amount visible (should be >= ${amountLabel}, or a clearly shown equivalent in the account currency)
- Account balance, wallet balance, or equity showing funds at or above the minimum
- Official ${brokerName} branding or account portal UI

Return a JSON object with exactly these fields:
{"confidence": 0.0 to 1.0, "reason": "brief explanation"}

confidence should be >= 0.9 if the image clearly shows a deposit meeting the minimum requirement for ${brokerName}.
confidence should be < 0.5 if the image is unrelated, blurry, suspicious, or clearly below the required amount.
Respond ONLY with the JSON object, nothing else.`,
  };

  return prompts[step];
}
