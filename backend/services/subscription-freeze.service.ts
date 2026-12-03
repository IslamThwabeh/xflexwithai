import { parseStoredUtcTimestamp as timestamp } from "../../shared/utcTimestamp";
const DAY_MS = 86_400_000;
type FrozenSnapshot = {
  isActive: boolean;
  isPaused: boolean;
  isPendingActivation: boolean;
  endDate: string;
  pausedAt: string | null;
  pausedRemainingDays: number | null;
  maxActivationDate: string | null;
  startDate: string;
};

/** A documented legacy/manual balance may differ from the old expiry.
 * Use exact milliseconds only when they agree with that saved balance. */
export function frozenRemainingMilliseconds(
  sub: Pick<FrozenSnapshot, "endDate" | "pausedAt" | "pausedRemainingDays">
) {
  const exact = sub.pausedAt
    ? timestamp(sub.endDate) - timestamp(sub.pausedAt)
    : NaN;
  const saved =
    typeof sub.pausedRemainingDays === "number" &&
    Number.isInteger(sub.pausedRemainingDays) &&
    sub.pausedRemainingDays >= 0
      ? sub.pausedRemainingDays
      : NaN;
  if (
    Number.isFinite(exact) &&
    exact >= 0 &&
    (!Number.isFinite(saved) || Math.ceil(exact / DAY_MS) === saved)
  )
    return exact;
  if (Number.isFinite(saved)) return saved * DAY_MS;
  throw new Error("The saved freeze duration requires review");
}

export function subscriptionPausePatch(
  sub: FrozenSnapshot,
  now: Date,
  reason?: string,
  until?: Date
) {
  if (!sub.isActive) throw new Error("Inactive subscriptions cannot be frozen");
  if (sub.isPaused) return null;
  if (sub.isPendingActivation)
    throw new Error("Activate the pending service before freezing it");
  const remaining = timestamp(sub.endDate) - now.getTime();
  if (!Number.isFinite(remaining) || remaining <= 0)
    throw new Error("Expired subscriptions cannot be frozen");
  if (until && (!Number.isFinite(until.getTime()) || until <= now))
    throw new Error("The freeze deadline must be in the future");
  return {
    isPaused: true,
    pausedAt: now.toISOString(),
    pausedReason: reason ?? null,
    pausedRemainingDays: Math.ceil(remaining / DAY_MS),
    frozenUntil: until?.toISOString() ?? null,
    updatedAt: now.toISOString(),
  };
}

export function subscriptionResumePatch(sub: FrozenSnapshot, now: Date) {
  if (!sub.isActive)
    throw new Error("Inactive subscriptions cannot be resumed");
  if (!sub.isPaused) return null;
  if (sub.isPendingActivation)
    throw new Error("Pending frozen services require review before resuming");
  const remaining = frozenRemainingMilliseconds(sub);
  return {
    isPaused: false,
    endDate: new Date(now.getTime() + remaining).toISOString(),
    pausedAt: null,
    pausedReason: null,
    pausedRemainingDays: null,
    frozenUntil: null,
    updatedAt: now.toISOString(),
  };
}
