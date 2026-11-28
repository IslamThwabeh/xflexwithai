import { useState } from 'react';
import { trpc } from '@/lib/trpc';
import { Button } from '@/components/ui/button';
import { useSupportAiStatus } from '@/hooks/useSupportAiStatus';
import { supportAiCountdown, type SupportAiControlState } from '@shared/supportAiControl';
import { formatAcademyDateTime, ACADEMY_TIME_LABEL_AR, ACADEMY_TIME_LABEL_EN } from '@shared/academyLocale';
import { toast } from 'sonner';

export default function SupportAiControls({ conversation, canManage, isRtl, actorName, onChanged }: {
  conversation: SupportAiControlState;
  canManage: boolean;
  isRtl: boolean;
  actorName?: string;
  onChanged: () => void;
}) {
  const { now, mode } = useSupportAiStatus(conversation);
  const [reviewed, setReviewed] = useState(false);
  const [minutes, setMinutes] = useState<30 | 60>(30);
  const mutation = trpc.supportChat.controlAI.useMutation({
    onSuccess: (_result, input) => {
      setReviewed(false);
      toast.success(isRtl
        ? input.action === 'schedule' ? 'تم تحديد موعد عودة الرد الآلي' : 'تم تحديث حالة الرد الآلي'
        : input.action === 'schedule' ? 'AI return scheduled' : 'AI response status updated');
      onChanged();
    },
    onError: error => {
      toast.error(error.data?.code === 'CONFLICT'
        ? isRtl ? 'تغيّرت المحادثة. راجع الحالة المحدّثة ثم حاول مجدداً.' : 'The conversation changed. Review the refreshed state and try again.'
        : error.message);
      onChanged();
    },
  });
  const change = (action: 'enable' | 'pause' | 'schedule' | 'cancel' | 'resolve') => mutation.mutate({
    conversationId: conversation.id, expectedVersion: conversation.aiStateVersion ?? 0,
    action, ...(action === 'schedule' ? { minutes, reviewed } : {}),
  });
  const reason = conversation.aiHoldReason === 'human_request'
    ? isRtl ? 'طلب الطالب موظفاً' : 'Student requested a human'
    : conversation.aiHoldReason === 'staff_reply'
      ? isRtl ? 'ردّ أحد الموظفين' : 'A staff member replied'
      : conversation.aiHoldReason === 'staff_hold'
        ? isRtl ? 'إيقاف يدوي من الفريق' : 'Staff paused AI'
        : conversation.aiHoldReason === 'staff_reviewed'
          ? isRtl ? 'راجع الفريق الحالة وحدّد عودة مؤقتة' : 'Staff reviewed the case and scheduled a return'
          : isRtl ? 'متابعة بشرية مطلوبة' : 'Human review required';
  return <section aria-label={isRtl ? 'التحكم بالرد الآلي' : 'AI response controls'} className="max-h-[32dvh] shrink-0 overflow-y-auto border-y bg-slate-50 px-3 py-2 text-sm space-y-2">
    <p className="font-semibold" role={mode === 'scheduled' ? 'timer' : 'status'}>
      {mode === 'closed' ? (isRtl ? 'المحادثة مغلقة' : 'Conversation closed')
        : mode === 'enabled' ? (isRtl ? 'الرد الآلي مفعّل للرسالة التالية' : 'AI enabled for the next message')
        : mode === 'scheduled' ? <>{isRtl ? 'عودة الرد الآلي بعد ' : 'AI returns in '}<bdi className="font-mono tabular-nums">{supportAiCountdown(conversation.aiResumeAt!, now)}</bdi></>
        : (isRtl ? 'متابعة بشرية حتى إعادة التفعيل' : 'Human handling until AI is enabled')}
    </p>
    {canManage && conversation.status === 'open' && mode !== 'enabled' && <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => change('enable')}>{isRtl ? 'تفعيل الرد الآلي الآن' : 'Enable AI now'}</Button>}
    <details>
      <summary className="cursor-pointer py-1 font-medium">{isRtl ? 'تفاصيل الحالة وخيارات المتابعة' : 'Status details and human handling'}</summary>
      <div className="space-y-3 py-2">
    {conversation.needsHuman && <p className="text-slate-600">{reason}</p>}
    {mode === 'scheduled' && <p className="text-slate-600">{formatAcademyDateTime(conversation.aiResumeAt!, isRtl ? 'ar' : 'en')} · {isRtl ? ACADEMY_TIME_LABEL_AR : ACADEMY_TIME_LABEL_EN}</p>}
    {conversation.aiChangedAt && Number.isFinite(Date.parse(conversation.aiChangedAt)) && <p className="text-slate-600">
      {isRtl ? 'آخر تغيير: ' : 'Last change: '}{formatAcademyDateTime(conversation.aiChangedAt, isRtl ? 'ar' : 'en')}
      {' · '}{conversation.aiChangedByType === 'timer' ? (isRtl ? 'انتهاء المهلة' : 'Deadline elapsed')
        : conversation.aiChangedByType === 'student' ? (isRtl ? 'الطالب' : 'Student')
        : actorName || (conversation.aiChangedByType === 'admin' ? `${isRtl ? 'أدمن' : 'Admin'} #${conversation.aiChangedById}`
          : conversation.aiChangedByType === 'support' ? `${isRtl ? 'موظف دعم' : 'Support'} #${conversation.aiChangedById}`
            : (isRtl ? 'النظام' : 'System'))}
    </p>}
    {canManage && conversation.status === 'open' && <>
      <p className="text-slate-600">{isRtl
        ? 'التفعيل يخص رسالة الطالب التالية؛ لا يرسل رداً تلقائياً على رسائل سابقة. أي رد بشري جديد أو طلب موظف يلغي الموعد.'
        : 'Enabling AI applies to the next student message; it does not answer old messages. A new human reply or human request cancels the deadline.'}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => change(mode === 'scheduled' ? 'cancel' : 'pause')}>{isRtl ? 'متابعة بشرية دون مؤقت' : 'Human handling without timer'}</Button>
        <Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => change('resolve')}>{isRtl ? 'تم الحل وإعادة تفعيل المساعد' : 'Resolve and enable AI'}</Button>
      </div>
      <label className="flex items-start gap-2 cursor-pointer">
        <input type="checkbox" className="mt-1 shrink-0" checked={reviewed} disabled={mutation.isPending} onChange={event => setReviewed(event.target.checked)} />
        <span>{isRtl ? 'راجعت الحالة وأنهيت ما يتطلب تدخلاً بشرياً؛ الرد الآلي مناسب للأسئلة التالية.' : 'I reviewed the case and completed the required human work; AI is suitable for subsequent questions.'}</span>
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">{isRtl ? 'العودة بعد' : 'Return after'}
          <select className="rounded-md border bg-white px-2 py-1.5" value={minutes} disabled={mutation.isPending} onChange={event => setMinutes(Number(event.target.value) as 30 | 60)}>
            <option value={30}>{isRtl ? '٣٠ دقيقة' : '30 minutes'}</option><option value={60}>{isRtl ? 'ساعة' : '1 hour'}</option>
          </select>
        </label>
        <Button size="sm" disabled={!reviewed || mutation.isPending} onClick={() => change('schedule')}>{mode === 'scheduled' ? (isRtl ? 'إعادة ضبط المدة من الآن' : 'Reset duration from now') : (isRtl ? 'جدولة عودة المساعد' : 'Schedule AI return')}</Button>
      </div>
    </>}
      </div>
    </details>
  </section>;
}
