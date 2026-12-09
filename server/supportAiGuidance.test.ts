import { describe, expect, it } from "vitest";
import {
  getSupportGuidance,
  supportHandoffAcknowledgement,
} from "../backend/services/support-ai-guidance.service";
const message = (content: string) => ({ senderType: "client", content });
describe("reviewed support guidance", () => {
  it('distinguishes repeated LexAI no-entry complaints from pending broker orders',()=>{
    const text='الليكس بضل يعطيني لا دخول ونفس النتيجة';
    expect(getSupportGuidance([message(text)],text)).toMatchObject({needsHuman:true,escalationReason:'repeated_failed_step'});
    const answer=getSupportGuidance([message(text)],text)!.answer;
    expect(answer).toContain('ليس أمرًا معلّقًا');expect(answer).toContain('فلسطين');expect(answer).not.toContain('عندك غلط');
    expect(getSupportGuidance([message('LexAI always says no entry')],'LexAI always says no entry')?.needsHuman).toBe(true);
  });
  it.each([
    "أنا مشتركه جديده بدي متابعه",
    "انا مشترك جديد بدي متابعة",
    "أنا مشترك جديد بدي متابعة",
    "انا مشتركة جديدة اريد متابعة",
    "I am a new subscriber and need follow-up",
  ])("routes onboarding consistently: %s", content => {
    expect(getSupportGuidance([message(content)], content)).toMatchObject({
      needsHuman: true,
      intent: "human_request",
    });
  });
  it.each([
    "أنا مشترك جديد بدي متابعة الدروس",
    "كيف أتابع درس جديد؟",
    "I am a new student and want to follow the lessons",
  ])("preserves learning requests: %s", content => {
    expect(getSupportGuidance([message(content)], content)).toBeNull();
  });
  it("respects declined calls and changes of topic", () => {
    const declined = "لا أريد مكالمة";
    expect(getSupportGuidance([message(declined)], declined)).toBeNull();
    const lesson = "كيف أنزل الدرس على الكمبيوتر؟";
    expect(
      getSupportGuidance([message(lesson), message("تثبيت الناسخ")], lesson)
    ).toBeNull();
    const call = "عندي سؤال في الدرس بدي مكالمة";
    expect(getSupportGuidance([message(call)], call)?.needsHuman).toBe(true);
    const billing = "انا مشترك جديد بدي متابعة الدفع";
    expect(getSupportGuidance([message(billing)], billing)).toBeNull();
    const connection = "كيف أحل مشكلة الاتصال بالانترنت؟";
    expect(getSupportGuidance([message(connection)], connection)).toBeNull();
  });
  it("routes a proposed call time using only student context", () => {
    const latest = "بكرا الساعة أربعة مناسب؟";
    expect(
      getSupportGuidance([message(latest), message("اريد مكالمة زوم")], latest)
        ?.needsHuman
    ).toBe(true);
    expect(
      getSupportGuidance(
        [message(latest), { senderType: "bot", content: "اريد مكالمة زوم" }],
        latest
      )
    ).toBeNull();
  });
  it("does not promise short waits outside published hours", () => {
    const friday = new Date("2026-11-27T15:00:00Z");
    for (const arabic of [true, false]) {
      const reply = supportHandoffAcknowledgement(arabic, true, friday);
      expect(reply).toContain(
        arabic ? "خارج ساعات العمل" : "outside working hours"
      );
      expect(reply).toContain(
        arabic ? "ليس حجزًا مؤكدًا" : "not a confirmed booking"
      );
      expect(reply).toContain(arabic ? "فلسطين" : "Palestine");
    }
  });
  it("uses Palestine seasonal hours", () => {
    expect(
      supportHandoffAcknowledgement(
        false,
        false,
        new Date("2026-07-01T12:00:00Z")
      )
    ).not.toContain("outside");
    expect(
      supportHandoffAcknowledgement(
        false,
        false,
        new Date("2026-11-25T17:00:00Z")
      )
    ).toContain("outside");
  });
  it("clarifies copier/device without app availability or OTP bypass claims", () => {
    const latest = "كيف انزل الناسخ على سطح المكتب بدون رمز كل مرة؟";
    const reply = getSupportGuidance([message(latest)], latest);
    expect(reply).toMatchObject({
      needsHuman: false,
      validationIssue: "deterministic_copier_clarification",
    });
    expect(reply?.answer).toContain("نوع جهازك والمتصفح");
    expect(reply?.answer).toContain("لا ترسل");
    expect(reply?.answer).not.toContain("لا يوجد تطبيق");
  });
  it("simplifies established broker transfer confusion with a copyable action", () => {
    const latest = "كيف ما فهمت اشي ممكن توضيح";
    const reply = getSupportGuidance(
      [message(latest), message("عندي حساب حالي VT Markets بدي نقل وكالة")],
      latest
    );
    expect(reply?.answer).toContain("«لدي حساب حالي");
    expect(reply?.answer).toContain("7447512");
    expect(reply?.answer).toContain("dOwr0sLk");
    expect(reply?.answer).not.toContain("rawan");
  });
  it("never establishes broker context from a previous bot mistake or academy recovery", () => {
    const latest = "ممكن توضيح ما فهمت";
    expect(
      getSupportGuidance(
        [
          message(latest),
          { senderType: "bot", content: "VT Markets نقل وكالة" },
        ],
        latest
      )
    ).toBeNull();
    const recovery = "بدي اغير ايميل حساب الاكاديمية";
    expect(
      getSupportGuidance(
        [message(recovery), message("VT Markets نقل وكالة")],
        recovery
      )
    ).toBeNull();
  });
});
