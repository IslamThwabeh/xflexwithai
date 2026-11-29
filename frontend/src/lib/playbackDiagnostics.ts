import { resolveTrpcUrl } from './apiBase';

const STORAGE_KEY = 'xflex:playback-diagnostics:v1';
const MAX_PENDING = 12;
const MAX_PER_HOUR = 24;
export const PLAYBACK_DIAGNOSTIC_VERSION = 'playback-session-v1';
export type PlaybackDiagnosticReason = 'playback_started' | 'playback_error' | 'playback_stalled'
  | 'progress_save_failed' | 'idle_logout' | 'auth_redirect';
type MediaDetails = {
  kind?: 'course' | 'recording';
  entityId?: number;
  seconds?: number;
  readyState?: number;
  networkState?: number;
  mediaError?: number;
  paused?: boolean;
  ended?: boolean;
  seeking?: boolean;
};
type PendingEvent = { id: string; userId: number; metadata: Record<string, unknown> };
let authenticatedUserId: number | null = null;
let ownerId: number | null = null;
let pending: PendingEvent[] = [];
let sending: Promise<void> | null = null;
let budgetStartedAt = 0;
let budgetUsed = 0;
const lastReported = new Map<string, number>();
const reasons: PlaybackDiagnosticReason[] = ['playback_started', 'playback_error', 'playback_stalled',
  'progress_save_failed', 'idle_logout', 'auth_redirect'];

function cleanMetadata(value: Record<string, unknown>): Record<string, unknown> | null {
  if (!reasons.includes(value.reason as PlaybackDiagnosticReason)
    || value.version !== PLAYBACK_DIAGNOSTIC_VERSION || typeof value.reportedAt !== 'string'
    || !Number.isFinite(Date.parse(value.reportedAt))
    || Math.abs(Date.now() - Date.parse(value.reportedAt)) > 86_400_000) return null;
  const result: Record<string, unknown> = { version: PLAYBACK_DIAGNOSTIC_VERSION, reason: value.reason,
    reportedAt: value.reportedAt };
  if (typeof value.id === 'string' && /^[\da-f-]{36}$/i.test(value.id)) result.id = value.id;
  for (const [key, choices] of Object.entries({ page: ['course', 'recordings', 'other'],
    browser: ['edge', 'firefox', 'chrome', 'safari', 'other'],
    platform: ['ios', 'android', 'windows', 'mac', 'other'], kind: ['course', 'recording'] })) {
    if (choices.includes(value[key] as string)) result[key] = value[key];
  }
  for (const key of ['visible', 'online', 'fullscreen', 'paused', 'ended', 'seeking']) if (typeof value[key] === 'boolean') result[key] = value[key];
  for (const [key, max] of Object.entries({ entityId: 1_000_000_000, seconds: 604800,
    readyState: 4, networkState: 3, mediaError: 4 })) {
    if (typeof value[key] === 'number' && Number.isSafeInteger(value[key]) && value[key] >= 0 && value[key] <= max) result[key] = value[key];
  }
  return result;
}

function persist() {
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ownerId, pending, budgetStartedAt, budgetUsed })); } catch { /* best effort */ }
}

function restore() {
  if (ownerId !== null) return;
  try {
    if (typeof sessionStorage === 'undefined') return;
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
    if (Number.isSafeInteger(stored?.ownerId) && stored.ownerId > 0) {
      ownerId = stored.ownerId;
      // Never replay arbitrary stored metadata. Old events only survive one day.
      pending = (Array.isArray(stored.pending) ? stored.pending : []).slice(-MAX_PENDING)
        .flatMap((entry: PendingEvent) => {
          const metadata = entry?.metadata && cleanMetadata(entry.metadata);
          return entry?.userId === ownerId && typeof entry.id === 'string' && metadata
            ? [{ id: entry.id.slice(0, 36), userId: ownerId!, metadata }] : [];
        });
      if (Number.isFinite(stored.budgetStartedAt) && Number.isSafeInteger(stored.budgetUsed)) {
        budgetStartedAt = stored.budgetStartedAt;
        budgetUsed = Math.max(0, Math.min(MAX_PER_HOUR, stored.budgetUsed));
      }
    }
  } catch { /* private mode or corrupted storage */ }
}

function flush(): Promise<void> {
  if (sending) return sending;
  if (!authenticatedUserId || authenticatedUserId !== ownerId || !pending.length) return Promise.resolve();
  const userId = authenticatedUserId;
  sending = (async () => {
    for (let attempt = 0; attempt < MAX_PENDING && pending.length; attempt++) {
      if (authenticatedUserId !== userId || ownerId !== userId) break;
      const entry = pending[0];
      try {
        const response = await fetch(`${resolveTrpcUrl()}/engagement.track`, {
          method: 'POST', credentials: 'include', keepalive: true,
          headers: { 'Content-Type': 'application/json', 'x-xflex-request': 'web' },
          body: JSON.stringify({ json: {
            eventType: 'playback_diagnostic', entityType: 'playback_session',
            metadata: JSON.stringify(entry.metadata),
          } }), signal: AbortSignal.timeout(4_000),
        });
        if (!response.ok) break;
        const result = await response.json();
        if (result?.result?.data?.json?.success !== true) break;
        pending = pending.filter(value => value.id !== entry.id);
        persist();
      } catch { break; }
    }
  })().finally(() => {
    sending = null;
    if (authenticatedUserId && authenticatedUserId !== userId) void flush();
  });
  return sending;
}

export function setPlaybackDiagnosticUser(userId: number | null, forget = false) {
  restore();
  authenticatedUserId = userId;
  if (forget) { ownerId = null; pending = []; persist(); return; }
  if (userId && ownerId !== userId) {
    // Discard another account's queue rather than attributing it to this login.
    ownerId = userId;
    pending = [];
    lastReported.clear();
    budgetUsed = 0;
    persist();
  }
  if (userId) void flush();
}

export function getPlaybackMediaDetails(media?: HTMLMediaElement): MediaDetails {
  const kind = media?.dataset.studentPlaybackKind;
  const entityId = Number(media?.dataset.studentPlaybackId);
  return media ? {
    kind: kind === 'course' || kind === 'recording' ? kind : undefined,
    entityId: Number.isSafeInteger(entityId) && entityId > 0 ? entityId : undefined,
    seconds: Number.isFinite(media.currentTime) ? Math.floor(media.currentTime) : 0,
    readyState: media.readyState, networkState: media.networkState,
    mediaError: media.error?.code,
    paused: media.paused, ended: media.ended, seeking: media.seeking,
  } : {};
}

function collectPlaybackDiagnostic(reason: PlaybackDiagnosticReason, media?: HTMLMediaElement) {
  restore();
  if (!ownerId || typeof window === 'undefined') return;
  media ??= document.querySelector<HTMLVideoElement>('video[data-student-playback-kind]') ?? undefined;
  const now = Date.now();
  const details = getPlaybackMediaDetails(media);
  const key = `${reason}:${details.kind}:${details.entityId}`;
  if (now - (lastReported.get(key) ?? 0) < 60_000) return;
  if (now - budgetStartedAt >= 3_600_000) { budgetStartedAt = now; budgetUsed = 0; }
  if (budgetUsed >= MAX_PER_HOUR) return;
  budgetUsed++;
  lastReported.set(key, now);
  const ua = navigator.userAgent;
  const id = crypto.randomUUID();
  const path = location.pathname;
  pending.push({ id, userId: ownerId, metadata: {
    id, version: PLAYBACK_DIAGNOSTIC_VERSION, reason, reportedAt: new Date(now).toISOString(),
    page: /^\/course\/\d+$/.test(path) ? 'course' : path === '/live-package' ? 'recordings' : 'other',
    browser: /Edg\//.test(ua) ? 'edge' : /Firefox|FxiOS/.test(ua) ? 'firefox'
      : /Chrome|CriOS/.test(ua) ? 'chrome' : /Safari/.test(ua) ? 'safari' : 'other',
    platform: /iPhone|iPad|iPod/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android'
      : /Windows/.test(ua) ? 'windows' : /Mac/.test(ua) ? 'mac' : 'other',
    visible: document.visibilityState === 'visible', online: navigator.onLine,
    fullscreen: Boolean(document.fullscreenElement || (media as HTMLVideoElement | undefined)
      && (media as HTMLVideoElement & { webkitDisplayingFullscreen?: boolean }).webkitDisplayingFullscreen),
    ...details,
  } });
  pending = pending.slice(-MAX_PENDING);
  persist();
  void flush();
}

export function reportPlaybackDiagnostic(reason: PlaybackDiagnosticReason, media?: HTMLMediaElement) {
  try { collectPlaybackDiagnostic(reason, media); } catch { /* Diagnostics must never interrupt playback or sign-in. */ }
}
