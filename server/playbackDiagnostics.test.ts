import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../frontend/src/lib/apiBase', () => ({ resolveTrpcUrl: () => '/api/trpc' }));
const storage = new Map<string, string>();
const store = { getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value) };
const ok = () => Promise.resolve({ ok: true, json: async () => ({ result: { data: { json: { success: true } } } }) });
let fetchMock: ReturnType<typeof vi.fn>;
const payload = (index = 0) => JSON.parse(JSON.parse(fetchMock.mock.calls[index][1].body).json.metadata);
const settle = async () => { for (let i = 0; i < 25; i++) await Promise.resolve(); };
beforeEach(() => {
  vi.resetModules(); storage.clear(); fetchMock = vi.fn().mockImplementation(ok);
  vi.stubGlobal('window', {}); vi.stubGlobal('sessionStorage', store);
  vi.stubGlobal('location', { pathname: '/course/1', search: '?token=PRIVATE' });
  vi.stubGlobal('document', { visibilityState: 'visible', fullscreenElement: null, querySelector: () => null });
  vi.stubGlobal('navigator', { userAgent: 'PRIVATE Android Chrome/100', onLine: true });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());
describe('bounded authenticated playback diagnostics', () => {
  it('cannot break playback when browser diagnostic capabilities are unavailable', async () => {
    const diagnostics = await import('../frontend/src/lib/playbackDiagnostics');
    diagnostics.setPlaybackDiagnosticUser(213);
    vi.stubGlobal('crypto', {});
    expect(() => diagnostics.reportPlaybackDiagnostic('playback_error')).not.toThrow();
  });
  it('sends useful allowlisted metadata without URLs, credentials or raw browser identity', async () => {
    const diagnostics = await import('../frontend/src/lib/playbackDiagnostics');
    diagnostics.setPlaybackDiagnosticUser(213);
    diagnostics.reportPlaybackDiagnostic('idle_logout'); await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(payload()).toMatchObject({ reason: 'idle_logout', browser: 'chrome', platform: 'android', page: 'course' });
    expect(JSON.stringify(payload())).not.toContain('PRIVATE');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: 'include', keepalive: true });
  });
  it('retains a failed sign-out diagnostic and delivers it after the same account logs in again', async () => {
    let diagnostics = await import('../frontend/src/lib/playbackDiagnostics');
    diagnostics.setPlaybackDiagnosticUser(213); fetchMock.mockResolvedValueOnce({ ok: false });
    diagnostics.reportPlaybackDiagnostic('auth_redirect'); await settle();
    expect(JSON.parse(storage.values().next().value!).pending).toHaveLength(1);
    vi.resetModules(); diagnostics = await import('../frontend/src/lib/playbackDiagnostics');
    diagnostics.setPlaybackDiagnosticUser(213); await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(payload(0).id).toBe(payload(1).id);
    expect(JSON.parse(storage.values().next().value!).pending).toHaveLength(0);
  });
  it('does not attribute another account’s queued failures to the next signed-in account', async () => {
    let diagnostics = await import('../frontend/src/lib/playbackDiagnostics');
    diagnostics.setPlaybackDiagnosticUser(213); fetchMock.mockResolvedValueOnce({ ok: false });
    diagnostics.reportPlaybackDiagnostic('auth_redirect'); await settle();
    vi.resetModules(); diagnostics = await import('../frontend/src/lib/playbackDiagnostics');
    diagnostics.setPlaybackDiagnosticUser(999); await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    diagnostics.setPlaybackDiagnosticUser(null, true);
    diagnostics.reportPlaybackDiagnostic('idle_logout'); await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('deduplicates repeated failures and caps retained events and hourly collection across reloads', async () => {
    let diagnostics = await import('../frontend/src/lib/playbackDiagnostics');
    diagnostics.setPlaybackDiagnosticUser(213); fetchMock.mockResolvedValue({ ok: false });
    diagnostics.reportPlaybackDiagnostic('playback_error'); await settle();
    diagnostics.reportPlaybackDiagnostic('playback_error'); await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    for (let id = 1; id <= 35; id++) diagnostics.reportPlaybackDiagnostic('playback_error', {
      dataset: { studentPlaybackKind: 'course', studentPlaybackId: String(id) }, currentTime: 4, readyState: 0,
      networkState: 3, error: { code: 4 }, paused: true, seeking: false, ended: false,
    } as any);
    await settle();
    const saved = JSON.parse(storage.values().next().value!);
    expect(saved.budgetUsed).toBe(24); expect(saved.pending).toHaveLength(12);
    vi.resetModules(); diagnostics = await import('../frontend/src/lib/playbackDiagnostics');
    diagnostics.setPlaybackDiagnosticUser(213); await settle();
    const count = fetchMock.mock.calls.length;
    diagnostics.reportPlaybackDiagnostic('progress_save_failed'); await settle();
    expect(fetchMock).toHaveBeenCalledTimes(count);
  });
  it('strips unexpected fields from restored events and drops expired events', async () => {
    const now = new Date().toISOString();
    storage.set('xflex:playback-diagnostics:v1', JSON.stringify({ ownerId: 213, pending: [
      { id: 'test', userId: 213, metadata: { version: 'playback-session-v1', reason: 'auth_redirect', reportedAt: now, token: 'PRIVATE' } },
      { id: 'old', userId: 213, metadata: { version: 'playback-session-v1', reason: 'auth_redirect', reportedAt: '2020-01-01' } },
    ] }));
    const diagnostics = await import('../frontend/src/lib/playbackDiagnostics');
    diagnostics.setPlaybackDiagnosticUser(213); await settle();
    expect(fetchMock).toHaveBeenCalledTimes(1); expect(JSON.stringify(payload())).not.toContain('PRIVATE');
  });
});
