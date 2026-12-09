import { describe, it, expect } from "vitest";
import {
  readLexaiDraft,
  writeLexaiDraft,
  removeLexaiDraft,
  type LexaiDraft,
} from "../frontend/src/lib/lexaiSession";
import { groupLexaiMessagesByDay } from "../frontend/src/lib/lexaiMessages";
const draft = (): LexaiDraft => ({
  flow: "specialized_h4",
  sessionKey: crypto.randomUUID(),
  parentRequestKey: crypto.randomUUID(),
  imageUrl: "",
  h4ImageUrl: "https://example.invalid/owned.png",
  timeframe: "M15",
  userAnalysis: "",
  pending: { key: crypto.randomUUID(), fingerprint: "synthetic-request" },
});
describe("LexAI recoverable user-scoped drafts and Palestine dates", () => {
  it("retains the exact logical request across reloads without leaking between accounts", () => {
    const map = new Map<string, string>();
    const store = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
    };
    const value = draft();
    writeLexaiDraft(store, 42, value);
    expect(readLexaiDraft(store, 42)).toEqual(value);
    expect(readLexaiDraft(store, 43)).toBeNull();
    removeLexaiDraft(store, 42);
    expect(readLexaiDraft(store, 42)).toBeNull();
  });
  it("does not break the interface if browser storage is denied or malformed", () => {
    const denied = {
      getItem: () => {
        throw Error();
      },
      setItem: () => {
        throw Error();
      },
      removeItem: () => {
        throw Error();
      },
    };
    expect(() => writeLexaiDraft(denied, 42, draft())).not.toThrow();
    expect(readLexaiDraft(denied, 42)).toBeNull();
    expect(
      readLexaiDraft(
        { ...denied, getItem: () => '{"flow":"specialized_h4"}' },
        42
      )
    ).toBeNull();
  });
  it("groups UTC messages by the academy calendar rather than the host timezone", () => {
    const groups = groupLexaiMessagesByDay(
      [
        { createdAt: "2026-12-09T21:59:00Z" },
        { createdAt: "2026-12-09T22:01:00Z" },
      ],
      "en-US"
    );
    expect(groups.map(g => g.key)).toEqual(["2026-12-09", "2026-12-10"]);
  });
});
