import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isAdvancingPlayback, type PlaybackSample } from '../frontend/src/lib/playbackActivity';

let cleanups: Array<() => void> = [];
vi.mock('react', () => ({
  useRef: (current: unknown) => ({ current }),
  useCallback: (callback: unknown) => callback,
  useEffect: (effect: () => (() => void) | undefined) => { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); },
}));
vi.mock('../frontend/src/lib/playbackDiagnostics', () => ({ reportPlaybackDiagnostic: vi.fn() }));
import { useIdleTimeout } from '../frontend/src/hooks/useIdleTimeout';
import { useStudentPlaybackActivity } from '../frontend/src/hooks/useStudentPlaybackActivity';
import { reportPlaybackDiagnostic } from '../frontend/src/lib/playbackDiagnostics';

class Media {
  currentTime = 0; paused = false; ended = false; seeking = false; readyState = 4;
  playbackRate = 1; isConnected = true; webkitDisplayingFullscreen = false;
  matches = () => true;
}
let listeners: Map<string, Set<(event: any) => void>>;
let doc: any;
const emit = (type: string, target: any, isTrusted = true) => {
  for (const listener of listeners.get(type) ?? []) listener({ type, target, isTrusted });
};

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-29T12:00:00Z')); vi.clearAllMocks();
  listeners = new Map(); cleanups = [];
  const add = (type: string, listener: (event: any) => void) => {
    if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type)!.add(listener);
  };
  const remove = (type: string, listener: (event: any) => void) => listeners.get(type)?.delete(listener);
  const storage = new Map<string, string>();
  const store = { getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) };
  vi.stubGlobal('window', { localStorage: store, sessionStorage: store, addEventListener: add, removeEventListener: remove });
  doc = { visibilityState: 'visible', pictureInPictureElement: null, addEventListener: add, removeEventListener: remove };
  vi.stubGlobal('document', doc); vi.stubGlobal('HTMLMediaElement', Media);
});
afterEach(() => { cleanups.forEach(cleanup => cleanup()); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('student playback session activity', () => {
  function mount(allowPlayback = true, timeoutMs = 30 * 60_000) {
    const idle = vi.fn(); const heartbeat = vi.fn();
    const record = useIdleTimeout({ timeoutMs, onIdle: idle, onActivity: heartbeat, activityStorageKey: 'synthetic' });
    useStudentPlaybackActivity(allowPlayback, record);
    return { idle, heartbeat };
  }
  it('keeps a student signed in through 65 minutes of genuinely advancing playback', () => {
    const { idle, heartbeat } = mount(); const media = new Media(); emit('timeupdate', media);
    for (let minute = 0; minute < 65 * 4; minute++) {
      vi.advanceTimersByTime(15_000); media.currentTime += 15; emit('timeupdate', media);
    }
    expect(idle).not.toHaveBeenCalled(); expect(heartbeat).toHaveBeenCalledTimes(260);
    expect(reportPlaybackDiagnostic).toHaveBeenCalledTimes(1);
  });
  it.each(['pause', 'stall', 'hidden', 'seek', 'synthetic', 'ended'])('expires normally for %s rather than treating an open player as activity', mode => {
    const { idle } = mount(); const media = new Media(); emit('timeupdate', media);
    for (let step = 0; step < 124; step++) {
      vi.advanceTimersByTime(15_000);
      media.paused = mode === 'pause'; media.ended = mode === 'ended';
      media.seeking = mode === 'seek'; doc.visibilityState = mode === 'hidden' ? 'hidden' : 'visible';
      if (mode !== 'stall') media.currentTime += 15;
      emit('timeupdate', media, mode !== 'synthetic');
    }
    expect(idle).toHaveBeenCalledTimes(1);
  });
  it('preserves the 15-minute staff timeout while a video plays', () => {
    const { idle } = mount(false, 15 * 60_000); const media = new Media();
    for (let step = 0; step < 64; step++) {
      vi.advanceTimersByTime(15_000); media.currentTime += 15; emit('timeupdate', media);
    }
    expect(idle).toHaveBeenCalledTimes(1);
  });
  it.each(['fullscreen', 'pictureInPicture'])('counts native %s playback when the browser reports the document hidden', mode => {
    const { heartbeat } = mount(); const media = new Media(); doc.visibilityState = 'hidden';
    if (mode === 'fullscreen') media.webkitDisplayingFullscreen = true; else doc.pictureInPictureElement = media;
    emit('timeupdate', media); vi.advanceTimersByTime(15_000); media.currentTime = 15; emit('timeupdate', media);
    expect(heartbeat).toHaveBeenCalledTimes(1);
  });
  it('logs prolonged buffering and media failure without resetting idle', () => {
    const { heartbeat } = mount(); const media = new Media(); emit('waiting', media);
    vi.advanceTimersByTime(15_000); emit('error', media);
    expect(reportPlaybackDiagnostic).toHaveBeenCalledWith('playback_stalled', media);
    expect(reportPlaybackDiagnostic).toHaveBeenCalledWith('playback_error', media);
    expect(heartbeat).not.toHaveBeenCalled();
  });
  it('cancels a buffering report when progress resumes and removes listeners on unmount', () => {
    mount(); const media = new Media(); emit('timeupdate', media); emit('waiting', media);
    vi.advanceTimersByTime(1_000); media.currentTime = 1; emit('timeupdate', media);
    vi.advanceTimersByTime(15_000);
    expect(reportPlaybackDiagnostic).not.toHaveBeenCalledWith('playback_stalled', media);
    cleanups.forEach(cleanup => cleanup()); cleanups = [];
    expect([...listeners.values()].every(set => set.size === 0)).toBe(true);
  });
});

describe('advancing playback evidence', () => {
  const sample: PlaybackSample = { time: 10, at: 10_000, paused: false, ended: false,
    seeking: false, readyState: 4, playbackRate: 1, visible: true };
  it('rejects seek jumps, backward motion, stale samples, and missing initial evidence', () => {
    expect(isAdvancingPlayback(sample, { ...sample, at: 11_000, time: 80 })).toBe(false);
    expect(isAdvancingPlayback(sample, { ...sample, at: 11_000, time: 2 })).toBe(false);
    expect(isAdvancingPlayback(sample, { ...sample, at: 60_000, time: 60 })).toBe(false);
    expect(isAdvancingPlayback(undefined, sample)).toBe(false);
    expect(isAdvancingPlayback(sample, { ...sample, at: 11_000, time: 12, playbackRate: 2 })).toBe(true);
  });
});
