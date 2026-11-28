import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../backend/db', async () => ({
  ...await vi.importActual<typeof import('../backend/db')>('../backend/db'),
  getAdminByEmail: vi.fn(), hasAnyRole: vi.fn(), updateSupportAiControl: vi.fn(),
  getOrCreateSupportConversation: vi.fn(), getSupportConversation: vi.fn(),
}));
import { appRouter } from '../backend/routers';
import * as db from '../backend/db';

const caller = (user: any = { id: 123, email: 'support@example.test', isStaff: true }) => appRouter.createCaller({
  req: { headers: {}, method: 'POST', path: '/api/trpc/supportChat.controlAI' },
  user, setCookie() {}, clearCookie() {},
} as any);
const input = { conversationId: 10, expectedVersion: 7, action: 'enable' as const };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(db.getAdminByEmail).mockResolvedValue(null);
  vi.mocked(db.hasAnyRole).mockResolvedValue(false);
  vi.mocked(db.updateSupportAiControl).mockResolvedValue({ id: 10, aiStateVersion: 8 });
  vi.mocked(db.getOrCreateSupportConversation).mockResolvedValue({ id: 10, userId: 123, aiStateVersion: 9 } as any);
});

describe('support AI control authority and concurrency', () => {
  it('rejects anonymous callers before a write', async () => {
    await expect(caller(null).supportChat.controlAI(input)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(db.updateSupportAiControl).not.toHaveBeenCalled();
  });
  it('does not infer authority from an unrelated staff flag', async () => {
    await expect(caller().supportChat.controlAI(input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(db.hasAnyRole).toHaveBeenCalledWith(123, ['support']);
    expect(db.updateSupportAiControl).not.toHaveBeenCalled();
  });
  it('lets support update the displayed version with server-selected actor identity', async () => {
    vi.mocked(db.hasAnyRole).mockResolvedValue(true);
    await caller().supportChat.controlAI(input);
    expect(db.updateSupportAiControl).toHaveBeenCalledWith({ ...input, actorType: 'support', actorId: 123 });
  });
  it('lets full admins manage AI without a support role', async () => {
    vi.mocked(db.getAdminByEmail).mockResolvedValue({ id: 8 } as any);
    await caller().supportChat.controlAI(input);
    expect(db.hasAnyRole).not.toHaveBeenCalled();
    expect(db.updateSupportAiControl).toHaveBeenCalledWith({ ...input, actorType: 'admin', actorId: 123 });
  });
  it('rejects a schedule without completed human review', async () => {
    vi.mocked(db.hasAnyRole).mockResolvedValue(true);
    await expect(caller().supportChat.controlAI({ ...input, action: 'schedule', minutes: 30 })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(db.updateSupportAiControl).not.toHaveBeenCalled();
  });
  it('surfaces stale version conflicts rather than claiming success', async () => {
    vi.mocked(db.hasAnyRole).mockResolvedValue(true);
    vi.mocked(db.updateSupportAiControl).mockResolvedValue(null);
    await expect(caller().supportChat.controlAI(input)).rejects.toMatchObject({ code: 'CONFLICT' });
  });
  it('binds student resume to their own conversation and the version they saw', async () => {
    await caller({ id: 123, email: 'student@example.test', isStaff: false }).supportChat.resumeAI({ expectedVersion: 7 });
    expect(db.updateSupportAiControl).toHaveBeenCalledWith({ ...input, actorType: 'student', actorId: 123 });
  });
  it('also restricts the compatibility clear endpoint to admins and support', async () => {
    await expect(caller().supportChat.clearEscalation({ conversationId: 10 })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(db.updateSupportAiControl).not.toHaveBeenCalled();
  });
  it('requires old staff pages to refresh rather than release a newer handoff without a version', async () => {
    vi.mocked(db.hasAnyRole).mockResolvedValue(true);
    await expect(caller().supportChat.clearEscalation({ conversationId: 10 })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(db.updateSupportAiControl).not.toHaveBeenCalled();
    await caller().supportChat.clearEscalation({ conversationId: 10, expectedVersion: 7 });
    expect(db.updateSupportAiControl).toHaveBeenCalledWith({ ...input, actorType: 'support', actorId: 123 });
  });
});
