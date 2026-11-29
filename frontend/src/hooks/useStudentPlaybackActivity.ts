import { useEffect } from 'react';
import { isAdvancingPlayback, PLAYBACK_ACTIVITY_INTERVAL_MS, type PlaybackSample } from '../lib/playbackActivity';
import { reportPlaybackDiagnostic } from '../lib/playbackDiagnostics';

export function useStudentPlaybackActivity(enabled: boolean, onActivity: () => void) {
  useEffect(() => {
    if (!enabled) return;
    const samples = new WeakMap<HTMLMediaElement, PlaybackSample>();
    const pulses = new WeakMap<HTMLMediaElement, number>();
    const started = new WeakSet<HTMLMediaElement>();
    const stalls = new Map<HTMLMediaElement, ReturnType<typeof setTimeout>>();
    const clearStall = (media: HTMLMediaElement) => {
      clearTimeout(stalls.get(media));
      stalls.delete(media);
    };
    const handle = (event: Event) => {
      if (!event.isTrusted || !(event.target instanceof HTMLMediaElement)) return;
      const media = event.target;
      if (!media.matches('video[data-student-playback-kind]')) return;
      const video = media as HTMLVideoElement & { webkitDisplayingFullscreen?: boolean };
      const now = Date.now();
      const sample: PlaybackSample = {
        time: media.currentTime, at: now, paused: media.paused, ended: media.ended,
        seeking: media.seeking, readyState: media.readyState, playbackRate: media.playbackRate,
        visible: document.visibilityState === 'visible' || Boolean(video.webkitDisplayingFullscreen)
          || document.pictureInPictureElement === media,
      };
      if (event.type === 'timeupdate') {
        if (isAdvancingPlayback(samples.get(media), sample)) {
          clearStall(media);
          if (!started.has(media)) {
            started.add(media);
            reportPlaybackDiagnostic('playback_started', media);
          }
          if (now - (pulses.get(media) ?? 0) >= PLAYBACK_ACTIVITY_INTERVAL_MS) {
            pulses.set(media, now);
            onActivity();
          }
        }
      } else if (event.type === 'error') {
        reportPlaybackDiagnostic('playback_error', media);
        clearStall(media);
      } else if ((event.type === 'waiting' || event.type === 'stalled') && !media.paused) {
        if (!stalls.has(media)) stalls.set(media, setTimeout(() => {
          stalls.delete(media);
          if (media.isConnected && !media.paused && !media.ended) reportPlaybackDiagnostic('playback_stalled', media);
        }, 15_000));
      } else {
        clearStall(media);
        if (event.type === 'emptied') started.delete(media);
      }
      samples.set(media, sample);
    };
    const events = ['timeupdate', 'seeking', 'seeked', 'pause', 'ended', 'emptied', 'error', 'waiting', 'stalled'];
    for (const event of events) document.addEventListener(event, handle, true);
    return () => {
      for (const event of events) document.removeEventListener(event, handle, true);
      for (const timer of stalls.values()) clearTimeout(timer);
    };
  }, [enabled, onActivity]);
}
