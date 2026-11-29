export const PLAYBACK_ACTIVITY_INTERVAL_MS = 15_000;

export type PlaybackSample = {
  time: number;
  at: number;
  paused: boolean;
  ended: boolean;
  seeking: boolean;
  readyState: number;
  playbackRate: number;
  visible: boolean;
};

// Seeking, buffering and a merely open player must not extend a session.
export function isAdvancingPlayback(previous: PlaybackSample | undefined, current: PlaybackSample) {
  if (!previous || !current.visible || current.paused || current.ended || current.seeking
    || previous.seeking || current.readyState < 2 || current.playbackRate <= 0) return false;
  const elapsed = (current.at - previous.at) / 1000;
  const advanced = current.time - previous.time;
  return elapsed > 0 && elapsed <= 30 && advanced > 0
    && advanced <= elapsed * Math.min(current.playbackRate, 16) + 1;
}
