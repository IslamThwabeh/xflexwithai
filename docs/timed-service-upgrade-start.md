# New services introduced by package upgrades

Status: bundled into the subscription integrity review and unified release; see `docs/subscription-integrity-review.md` for the final deployment state.

A Basic customer who upgraded to Comprehensive after the original protection deadline could receive fewer than the key's full LexAI days. Basic did not include LexAI, but fulfillment treated the nonexistent LexAI subscription as an existing pending service. The deadline helper therefore backdated its new service window to the Basic protection deadline.

The original targeted correction marks a newly created LexAI or Recommendations service as never having been pending under an earlier package. Its immediate window starts at fulfillment, with the full key duration. The combined release also preserves the remaining protection period for early upgrades, carries existing balances once and uses durable atomic operations for new redemptions. Those broader changes and migration 150 are documented in `docs/subscription-integrity-review.md`.

The integration tests run the real fulfillment and access functions against local D1 with captured production table definitions and synthetic accounts. They reproduce the premature expiry before the fix and verify the full new-service duration, custom key durations, missing Recommendations, original protection deadlines, first-purchase pending status, active-service usage/stacking, and repeated fulfillment. Eight relevant test files pass (87 tests); TypeScript and the Worker build also pass. No real customer activation or provider send is used for these tests.

Historical account correction is a separate, owner-authorized operation: preserve original keys/orders and other services, record the old and corrected dates in an audit, grant only the approved compensation, and verify application access before notifying the customer. A runtime release does not automatically correct historical dates.
