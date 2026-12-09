export type LexaiGuidedFlow =
  | "menu"
  | "specialized_m15"
  | "specialized_h4"
  | "single"
  | "feedback_image";
export type LexaiDraft = {
  flow: LexaiGuidedFlow;
  sessionKey: string;
  parentRequestKey: string | null;
  imageUrl: string;
  h4ImageUrl: string;
  timeframe: string;
  userAnalysis: string;
  pending: { key: string; fingerprint: string } | null;
};
type SessionStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const key = (userId: number) => `lexai-draft-v2:${userId}`;
const uuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export function readLexaiDraft(
  store: SessionStore,
  userId: number
): LexaiDraft | null {
  try {
    const text = store.getItem(key(userId));
    if (!text || text.length > 24_000) return null;
    const v = JSON.parse(text);
    if (
      ![
        "menu",
        "specialized_m15",
        "specialized_h4",
        "single",
        "feedback_image",
      ].includes(v.flow) ||
      !uuid(v.sessionKey) ||
      !(v.parentRequestKey === null || uuid(v.parentRequestKey))
    )
      return null;
    if (
      typeof v.imageUrl !== "string" ||
      v.imageUrl.length > 2000 ||
      typeof v.h4ImageUrl !== "string" ||
      v.h4ImageUrl.length > 2000 ||
      typeof v.timeframe !== "string" ||
      v.timeframe.length > 12 ||
      typeof v.userAnalysis !== "string" ||
      v.userAnalysis.length > 5000
    )
      return null;
    if (
      v.pending !== null &&
      (!uuid(v.pending?.key) ||
        typeof v.pending.fingerprint !== "string" ||
        v.pending.fingerprint.length > 12_000)
    )
      return null;
    return v;
  } catch {
    return null;
  }
}
export function writeLexaiDraft(
  store: SessionStore,
  userId: number,
  draft: LexaiDraft
) {
  try {
    const text = JSON.stringify(draft);
    if (text.length <= 24_000) store.setItem(key(userId), text);
  } catch {
    /* Private browsing/storage limits must not break analysis. */
  }
}
export function removeLexaiDraft(store: SessionStore, userId: number) {
  try {
    store.removeItem(key(userId));
  } catch {}
}
