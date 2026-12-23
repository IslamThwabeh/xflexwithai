import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { nextPoll, recentChatActivity } from '../frontend/src/hooks/useBudgetedPoll';

it("bounds passive checks across quiet, sustained and burst traffic", () => {
  for (const mode of ["quiet", "busy", "alternating", "burst"]) {
    let credit = 10_000;
    let elapsed = 0;
    for (let i = 0; i < 500; i++) {
      const busy = mode === "busy" || (mode === "alternating" && i % 2 === 0)
        || (mode === "burst" && i % 24 >= 12);
      const poll = nextPoll(credit, busy);
      credit = poll.creditMs;
      elapsed += poll.delay;
      expect(credit).toBeGreaterThanOrEqual(0);
      expect(credit).toBeLessThanOrEqual(60_000);
      expect((i + 1) * 15_000).toBeLessThanOrEqual(elapsed + 10_000);
    }
  }
  expect(nextPoll(10_000, true).delay).toBe(5_000);
  expect(nextPoll(0, true).delay).toBe(15_000);
  expect(nextPoll(0, false).delay).toBe(20_000);
  expect(recentChatActivity([{ createdAt: new Date(0).toISOString() }], 60_000)).toBe(false);
  expect(recentChatActivity([{ createdAt: new Date(0).toISOString() }], 20_000)).toBe(true);
});

it("uses the existing expression index for open, legacy and analyst-scoped roots", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec(`
      CREATE TABLE recommendationMessages(id INTEGER PRIMARY KEY, userId INTEGER, parentId INTEGER, type TEXT, threadStatus TEXT, createdAt TEXT);
      CREATE INDEX idx_recommendation_messages_open_roots ON recommendationMessages(parentId, type, COALESCE(threadStatus, 'open'), createdAt DESC, id DESC);
      INSERT INTO recommendationMessages VALUES
        (1,1,NULL,'recommendation',NULL,'01'),(2,2,NULL,'recommendation','open','02'),
        (3,2,NULL,'recommendation','closed','03'),(4,2,1,'result',NULL,'04');
    `);
    const source = readFileSync('backend/db.ts','utf8').split('export async function getOpenRecommendationMessagesFeed')[1].split('const rootIds')[0];
    expect(source).toContain("COALESCE(${recommendationMessages.threadStatus}, 'open') = 'open'");
    const query = "SELECT id FROM recommendationMessages WHERE parentId IS NULL AND type='recommendation' AND COALESCE(threadStatus, 'open') = 'open'";
    expect(db.prepare(query+" ORDER BY createdAt DESC").all().map(r => r.id)).toEqual([2,1]);
    expect(db.prepare(query+" AND userId=1").all().map(r => r.id)).toEqual([1]);
    expect(JSON.stringify(db.prepare("EXPLAIN QUERY PLAN "+query+" ORDER BY createdAt DESC").all())).toContain("idx_recommendation_messages_open_roots");
  } finally {
    db.close();
  }
});
