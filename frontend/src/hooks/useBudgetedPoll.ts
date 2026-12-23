import { useEffect, useRef } from "react";

// Four automatic checks per visible minute on average. The first can run
// ten seconds early. Only time saved by slower checks pays for more bursts.
export function nextPoll(creditMs: number, active: boolean) {
  const delay = !active ? 20_000 : creditMs >= 10_000 ? 5_000 : 15_000;
  return { delay, creditMs: Math.min(60_000, creditMs + delay - 15_000) };
}

export function recentChatActivity(messages: { createdAt: string }[], now = Date.now()) {
  return messages.some(m => Math.abs(now - Date.parse(m.createdAt)) < 60_000);
}

export function useBudgetedPoll(
  enabled: boolean,
  active: boolean,
  refetch: (options: { cancelRefetch: boolean }) => Promise<unknown>,
) {
  const credit = useRef(10_000);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const next = nextPoll(credit.current, active);
      timer = setTimeout(async () => {
        if (cancelled || document.visibilityState !== "visible") return;
        credit.current = next.creditMs;
        try {
          await refetch({ cancelRefetch: false });
        } catch {
          // React Query exposes the error. Do not retry outside the budget.
        } finally {
          if (!cancelled) schedule();
        }
      }, next.delay);
    };
    schedule();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [enabled, active, refetch]);
}
