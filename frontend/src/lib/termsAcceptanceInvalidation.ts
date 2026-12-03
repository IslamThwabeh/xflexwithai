import type { QueryClient } from "@tanstack/react-query";
import { TERMS_ACCEPTANCE_REQUIRED_ERROR } from "../../../shared/legal";

/** An already-open tab can discover a rollout through a protected API response.
 * Recheck the gate once on that error; no interval/focus polling is introduced. */
export function subscribeToTermsAcceptanceChanges(client: QueryClient) {
  const recheck = (error: unknown) => {
    if (
      !(error instanceof Error) ||
      error.message !== TERMS_ACCEPTANCE_REQUIRED_ERROR
    )
      return;
    void client.invalidateQueries({ queryKey: [["auth", "termsStatus"]] });
  };
  const queryUnsubscribe = client.getQueryCache().subscribe(event => {
    if (event.type === "updated" && event.action.type === "error")
      recheck(event.query.state.error);
  });
  const mutationUnsubscribe = client.getMutationCache().subscribe(event => {
    if (event.type === "updated" && event.action.type === "error")
      recheck(event.mutation.state.error);
  });
  return () => {
    queryUnsubscribe();
    mutationUnsubscribe();
  };
}
