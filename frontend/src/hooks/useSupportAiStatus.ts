import { useEffect, useState } from 'react';
import { supportAiMode, type SupportAiControlState } from '@shared/supportAiControl';

/** Local clock only; existing chat queries remain the sole source of server updates. */
export function useSupportAiStatus(conversation?: SupportAiControlState | null) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!conversation || supportAiMode(conversation) !== 'scheduled') return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      const current = Date.now();
      setNow(current);
      if (supportAiMode(conversation, current) !== 'scheduled' && timer) {
        clearInterval(timer);
        timer = undefined;
      }
    };
    const visibility = () => {
      if (timer) clearInterval(timer);
      timer = undefined;
      update();
      if (document.visibilityState === 'visible' && supportAiMode(conversation) === 'scheduled') timer = setInterval(update, 1000);
    };
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [conversation?.id, conversation?.status, conversation?.needsHuman, conversation?.aiResumeAt, conversation?.aiHoldReason]);
  return { now, mode: conversation ? supportAiMode(conversation, now) : null };
}
