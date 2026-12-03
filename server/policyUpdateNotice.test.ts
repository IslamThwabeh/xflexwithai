import { describe, expect, it } from "vitest";
import { buildPolicyUpdateNotice, planPolicyUpdateRecipients, POLICY_UPDATE_EMAIL_EVENT } from "../shared/policyUpdateNotice";
import { classifyEmailDelivery } from "../shared/emailDeliveryClasses";
import { bindNoticeSql, parseNoticeWranglerOutput } from "../scripts/policy-update-notice";

describe("policy change notice", () => {
  it("reads remote import progress followed by JSON without replaying successful writes", () => {
    const result = [{ success: true, results: [{ "Total queries executed": 25 }], meta: { changes: 25 } }];
    expect(parseNoticeWranglerOutput(JSON.stringify(result))).toEqual(result);
    expect(parseNoticeWranglerOutput('X [WARNING] Remote import\nProcessed 25 queries.\n'+JSON.stringify(result,null,2))).toEqual(result);
    expect(() => parseNoticeWranglerOutput('[{"success":false}]')).toThrow();
    expect(() => parseNoticeWranglerOutput('Import failed\n[]')).toThrow();
  });
  it("safely binds quoted Arabic text, question marks and SQL-shaped email content at the CLI boundary", () => {
    const value = "Why? '); DELETE FROM users; -- سياسة";
    expect(bindNoticeSql("SELECT ?,?",[value,7])).toBe("SELECT 'Why? ''); DELETE FROM users; -- سياسة',7");
    expect(() => bindNoticeSql("SELECT ?",[])).toThrow(/Missing/);
    expect(() => bindNoticeSql("SELECT 1",[1])).toThrow(/Unused/);
  });
  it("links both exact bilingual documents and asks for explicit next-login acceptance", () => {
    const notice = buildPolicyUpdateNotice();
    expect(notice.text).toContain("النسخة v4");
    expect(notice.text).toContain("At your next sign-in");
    expect(notice.text).toContain("does not constitute acceptance");
    expect(notice.text).toContain("فلسطين");
    expect(notice.text).toContain("Palestine");
    for (const url of [notice.termsUrl, notice.refundUrl, notice.loginUrl]) expect(notice.html).toContain(`href="${url}"`);
    expect(notice.termsUrl).toBe("https://xflexacademy.com/legal/terms-v4");
    expect(notice.refundUrl).toBe("https://xflexacademy.com/legal/refund-v4");
    expect(notice.html).toContain('lang="ar" dir="rtl"');
    expect(notice.html).toContain('lang="en" dir="ltr"');
    expect(notice.text).not.toMatch(/token=|accepted=true|Cloudflare|Worker|Jordan|Amman/i);
    expect(classifyEmailDelivery({ eventType: POLICY_UPDATE_EMAIL_EVENT, emailCategory: "transactional" })).toBe("bulk");
  });
  it("includes customers with no current subscription and deduplicates normalized addresses", () => {
    const plan = planPolicyUpdateRecipients([
      { id: 1, email: " FIRST@example.com ", isStaff: false },
      { id: 2, email: "first@example.com", isStaff: false },
      { id: 3, email: "expired@example.com", isStaff: false },
      { id: 4, email: "new@example.com", isStaff: false },
    ]);
    expect(plan.recipients.map(r => r.userId)).toEqual([1,3,4]);
    expect(plan.skipped.duplicate).toBe(1);
  });
  it("excludes staff aliases, separate admins, disabled and invalid accounts", () => {
    const plan = planPolicyUpdateRecipients([
      { id: 1, email: "staff@example.com", isStaff: false },
      { id: 2, email: " STAFF@example.com ", isStaff: true },
      { id: 3, email: "owner@example.com", isStaff: false },
      { id: 4, email: "blocked@example.com", isStaff: false, loginBlockedAt: "now" },
      { id: 5, email: "bad\n@example.com", isStaff: false },
      { id: -1, email: "negative@example.com", isStaff: false },
    ], ["OWNER@example.com"]);
    expect(plan.recipients).toEqual([]);
    expect(plan.skipped).toEqual({ staff: 3, disabled: 1, invalid: 2, duplicate: 0 });
  });
  it("stops instead of silently truncating an oversized audience", () => {
    expect(() => planPolicyUpdateRecipients(Array.from({ length: 10001 }, (_, id) => ({ id, email: "a@example.com", isStaff: false })))).toThrow(/limit/);
  });
});
