import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { subscribeToTermsAcceptanceChanges } from "../frontend/src/lib/termsAcceptanceInvalidation";
import { TERMS_ACCEPTANCE_REQUIRED_ERROR } from "../shared/legal";

describe("terms recheck after a protected response", () => {
  it.each(["query", "mutation"])("refetches only the active consent query after a %s rejection", async kind => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } } });
    const key = [["auth", "termsStatus"], { input: { accountId: 7, loginAt: "new-login" } }];
    const other = [["courses", "myCourses"]];
    client.setQueryData(key, { requiresAcceptance: false });
    client.setQueryData(other, []);
    let reads = 0;
    const observer = new QueryObserver(client, { queryKey: key, staleTime: Infinity, queryFn: async () => { reads++; return { requiresAcceptance: true }; } });
    const unsubscribe = observer.subscribe(() => {});
    const stop = subscribeToTermsAcceptanceChanges(client);
    const fail = async () => { throw new Error(TERMS_ACCEPTANCE_REQUIRED_ERROR); };
    if (kind === "query") await expect(client.fetchQuery({ queryKey: [["service", "protected"]], queryFn: fail, retry: false })).rejects.toThrow(TERMS_ACCEPTANCE_REQUIRED_ERROR);
    else await expect(client.getMutationCache().build(client, { mutationFn: fail }).execute(undefined)).rejects.toThrow(TERMS_ACCEPTANCE_REQUIRED_ERROR);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(reads).toBe(1);
    expect(client.getQueryData(key)).toEqual({ requiresAcceptance: true });
    expect(client.getQueryState(other)?.isInvalidated).toBe(false);
    stop(); unsubscribe(); client.clear();
  });
  it("does not poll or invalidate consent after unrelated failures", async () => {
    const client = new QueryClient();
    const key = [["auth", "termsStatus"], { input: { accountId: 7, loginAt: "one" } }];
    client.setQueryData(key, { requiresAcceptance: false });
    const stop = subscribeToTermsAcceptanceChanges(client);
    await expect(client.fetchQuery({ queryKey: ["unrelated"], queryFn: async () => { throw Error("unavailable"); }, retry: false })).rejects.toThrow();
    expect(client.getQueryState(key)?.isInvalidated).toBe(false);
    stop(); client.clear();
  });
});
