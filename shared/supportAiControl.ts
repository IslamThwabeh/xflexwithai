export type SupportAiHoldReason = 'human_review' | 'human_request' | 'staff_reply' | 'staff_hold' | 'staff_reviewed';

export type SupportAiControlState = {
  id: number;
  status: string;
  needsHuman: boolean;
  aiResumeAt?: string | null;
  aiHoldReason?: string | null;
  aiStateVersion?: number;
  aiChangedByType?: string | null;
  aiChangedById?: number | null;
  aiChangedAt?: string | null;
};

export function supportAiReturnIsDue(conversation: SupportAiControlState, now = Date.now()) {
  return conversation.status === 'open' && conversation.needsHuman
    && conversation.aiHoldReason === 'staff_reviewed'
    && typeof conversation.aiResumeAt === 'string'
    && Number.isFinite(Date.parse(conversation.aiResumeAt))
    && Date.parse(conversation.aiResumeAt) <= now;
}

export function supportAiMode(conversation: SupportAiControlState, now = Date.now()) {
  if (conversation.status !== 'open') return 'closed' as const;
  if (!conversation.needsHuman || supportAiReturnIsDue(conversation, now)) return 'enabled' as const;
  if (conversation.aiHoldReason === 'staff_reviewed' && conversation.aiResumeAt
    && Number.isFinite(Date.parse(conversation.aiResumeAt))) return 'scheduled' as const;
  return 'human' as const;
}

export function supportAiCountdown(deadline: string, now: number) {
  const seconds = Math.max(0, Math.ceil((Date.parse(deadline) - now) / 1000));
  if (!Number.isFinite(seconds)) return '00:00';
  return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}
