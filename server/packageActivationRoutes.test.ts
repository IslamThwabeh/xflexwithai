import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../backend/db', async () => {

  const actual = await vi.importActual<typeof import('../backend/db')>('../backend/db');
  return {
    ...actual,
    getAdminByEmail: vi.fn(),
    getDb: vi.fn(),
    isFinanceOwnerAdmin: vi.fn(),
    hasAnyRole: vi.fn(),
    getOrderById: vi.fn(),
    getOrderActivationKeys: vi.fn(),
    getOrderFulfillmentAuthorization: vi.fn(),
    getOrderRenewalDetail: vi.fn(),
    assertRenewalKeyIssuanceReady: vi.fn(),
    updatePendingOrderActivationRecipient: vi.fn(),
    logAdminAction: vi.fn(),
    createOrder: vi.fn(),
    createOrderActivationKeys: vi.fn(),
    confirmOrderPayment: vi.fn(),
    confirmOrderSettlement:vi.fn(),
    updateOrderStatus: vi.fn(),
    logOrderStatusHistory: vi.fn(),
    getOrderItems: vi.fn(),
    getPackageById: vi.fn(),
    getUserById: vi.fn(),
    getUserByEmail: vi.fn(),
    createNotification: vi.fn(),
    deactivateUnusedOrderActivationKeys: vi.fn(),
    fulfillPackageEntitlements: vi.fn(),
    activatePackageKey: vi.fn(),
    ensureStudentSupportWelcome: vi.fn(),
    activateReferral: vi.fn(),
    createPackageKey: vi.fn(),
    getUnusedMatchingPackageKey: vi.fn(),
    assignPackageKey: vi.fn(),
    updateUnusedPackageKeyConfiguration: vi.fn(),
    getPackageKeyConfigurationHistory: vi.fn(),

    // These route scenarios start after explicit current-policy consent.
    getUserTermsAcceptanceStatus: vi.fn(async () => ({ gateEnabled: true, isClient: true, accepted: true, requiresAcceptance: false, latestAcceptance: null })),
  };
});

vi.mock('../backend/services/order-key-delivery.service', () => ({
  queueOrderKeyDelivery: vi.fn(), getOrderKeyDeliveryDetails: vi.fn(), getOrderKeyDeliveryBlockReason: vi.fn(),
}));
vi.mock('../backend/services/order-approval-review.service', async()=>({
 ...await vi.importActual<typeof import('../backend/services/order-approval-review.service')>('../backend/services/order-approval-review.service'),
 readOrderApprovalReview:vi.fn(async()=>({review:{version:'a'.repeat(64),blocked:[],warnings:[],hasMore:false},expression:'1',snapshot:'1'})),
}));
vi.mock('../backend/services/order-key-dispatch.service', () => ({ dispatchOrderKey: vi.fn() }));
vi.mock('../backend/services/email-outbox.service', async () => ({
  ...await vi.importActual<typeof import('../backend/services/email-outbox.service')>('../backend/services/email-outbox.service'),
  drainGenericEmailOutbox: vi.fn(),
}));

import { appRouter } from '../backend/routers';
import * as db from '../backend/db';
import { getOrderKeyDeliveryDetails, queueOrderKeyDelivery } from '../backend/services/order-key-delivery.service';
import { dispatchOrderKey } from '../backend/services/order-key-dispatch.service';
import { drainGenericEmailOutbox } from '../backend/services/email-outbox.service';
import { logger } from '../backend/_core/logger';
import { ORDER_KEY_ISSUANCE_PENDING_MESSAGE, formatOrderApprovalError } from '../shared/orderApprovalErrors';

const user = {
  id: 96,
  email: 'student@example.com',
  passwordHash: '',
  name: 'Student',
  phone: null,
  emailVerified: true,
  createdAt: '',
  updatedAt: '',
  lastSignedIn: '',
  isStaff: false,
};

function createCaller(currentUser = user) {
  const caller=appRouter.createCaller({
    req: {
      headers: {
        'cf-connecting-ip': '203.0.113.10',
        'user-agent': 'Activation Route Test',
      },
      method: 'POST',
      path: '/api/trpc/test',
    },
    user: currentUser,
    setCookie: () => {},
    clearCookie: () => {},
  } as any);
  return new Proxy(caller,{get:(target,key)=>key==='orders'?new Proxy(caller.orders,{get:(orders,method)=>method==='adminUpdateStatus'?
    (input:Parameters<typeof caller.orders.adminUpdateStatus>[0])=>caller.orders.adminUpdateStatus({approvalReview:{version:'a'.repeat(64),acknowledged:false,comment:''},...input}):Reflect.get(orders,method)}):Reflect.get(target,key)});
}

describe('package activation routes', () => {
  it('approves a complimentary renewal with fixed days and no cash-confirmation call',async()=>{
    prepareRenewal('pending',false);
    await expect(createCaller().orders.adminUpdateStatus({orderId:173,status:'completed',financialPayment:{baseAmountIlsMinor:0,rationale:'Approved customer loyalty gift',adjustmentReason:'Owner approved complimentary renewal',waiveRemainder:true,complimentaryConfirmed:true}})).resolves.toBeDefined();
    expect(db.confirmOrderPayment).not.toHaveBeenCalled();
    expect(db.confirmOrderSettlement).toHaveBeenCalledWith(expect.objectContaining({decision:expect.objectContaining({receivedIlsMinor:0})}));
    expect(db.createOrderActivationKeys).toHaveBeenCalledWith(expect.objectContaining({configurations:[expect.objectContaining({entitlementDays:30})]}));
  });
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(db.getDb).mockResolvedValue({$client:{prepare:()=>({bind:()=>({first:async()=>null})})}} as any);
    vi.mocked(db.getAdminByEmail).mockResolvedValue({ id: 1, email: user.email, name: 'Owner Admin' } as any);
    vi.mocked(db.isFinanceOwnerAdmin).mockResolvedValue(true);
    vi.mocked(db.getUnusedMatchingPackageKey).mockResolvedValue(undefined);
    vi.mocked(db.ensureStudentSupportWelcome).mockResolvedValue(false);
    vi.mocked(db.getOrderFulfillmentAuthorization).mockResolvedValue(undefined);
    vi.mocked(db.assertRenewalKeyIssuanceReady).mockResolvedValue(undefined);
    vi.mocked(queueOrderKeyDelivery).mockResolvedValue({ id: 501, created: true });
    vi.mocked(dispatchOrderKey).mockResolvedValue({ emailId: 501, supportStatus: 'delivered', busy: false });
    vi.mocked(drainGenericEmailOutbox).mockResolvedValue({ claimed: 1, sent: 1, failed: 0, skipped: 0 });
  });

  it.each([false, true])('checks the one-time welcome after fresh activation (retry=%s)', async alreadyActivated => {
    vi.mocked(db.activatePackageKey).mockResolvedValue({ success: true, isRenewal: false, isUpgrade: false, alreadyActivated } as any);
    await createCaller().packageKeys.activateKey({ keyCode: 'XFLEX-WELCOME' });
    expect(db.ensureStudentSupportWelcome).toHaveBeenCalledWith(user.id);
  });

  it.each([
    { success: false },
    { success: true, isRenewal: true },
    { success: true, isUpgrade: true },
  ])('does not start welcome delivery for $success/$isRenewal/$isUpgrade', async result => {
    vi.mocked(db.activatePackageKey).mockResolvedValue(result as any);
    await createCaller().packageKeys.activateKey({ keyCode: 'XFLEX-NO-WELCOME' });
    expect(db.ensureStudentSupportWelcome).not.toHaveBeenCalled();
  });

  it('rejects a malformed gift recipient before an order is created', async () => {
    await expect(createCaller().orders.create({
      items: [{ itemType: 'package', packageId: 1 }],
      paymentMethod: 'bank_transfer',
      isGift: true,
      giftEmail: '1',
      termsAcceptedAt: '2026-08-18T08:00:00.000Z',
      termsAcceptedVersion: 'v2',
    })).rejects.toMatchObject({ code: 'BAD_REQUEST' });

    expect(db.createOrder).not.toHaveBeenCalled();
  });

  it('corrects a pending non-gift recipient and records the audit details', async () => {
    const order = {
      id: 52,
      userId: user.id,
      status: 'awaiting_confirmation',
      isGift: true,
      giftEmail: '1',
    } as any;
    vi.mocked(db.getOrderById).mockResolvedValue(order);
    vi.mocked(db.getOrderActivationKeys).mockResolvedValue([] as any);
    vi.mocked(db.updatePendingOrderActivationRecipient).mockResolvedValue({
      ...order,
      isGift: false,
      giftEmail: null,
    });
    vi.mocked(db.logAdminAction).mockResolvedValue(undefined as any);

    const result = await createCaller().orders.adminCorrectActivationRecipient({
      orderId: 52,
      isGift: false,
      giftEmail: null,
      reason: 'Customer selected gift by mistake',
    });

    expect(result).toMatchObject({ id: 52, isGift: false, giftEmail: null });
    expect(db.updatePendingOrderActivationRecipient).toHaveBeenCalledWith({
      orderId: 52,
      isGift: false,
      giftEmail: null,
    });
    expect(db.logAdminAction).toHaveBeenCalledWith(1, user.id, 'correct_order_activation_recipient', expect.objectContaining({
      orderId: 52,
      actorType: 'admin',
      previous: { isGift: true, giftEmail: '1' },
      next: { isGift: false, giftEmail: null },
      reason: 'Customer selected gift by mistake',
    }));
  });

  it('refuses recipient correction after an activation key exists', async () => {
    vi.mocked(db.getOrderById).mockResolvedValue({
      id: 53,
      userId: user.id,
      status: 'paid',
      isGift: false,
      giftEmail: null,
    } as any);
    vi.mocked(db.getOrderActivationKeys).mockResolvedValue([{ id: 900 }] as any);

    await expect(createCaller().orders.adminCorrectActivationRecipient({
      orderId: 53,
      isGift: false,
      giftEmail: null,
      reason: 'Requested recipient correction',
    })).rejects.toMatchObject({ code: 'BAD_REQUEST' });

    expect(db.updatePendingOrderActivationRecipient).not.toHaveBeenCalled();
    expect(db.logAdminAction).not.toHaveBeenCalled();
  });

  it('approves payment by issuing an assigned key without granting entitlements', async () => {
    const order = {
      id: 23,
      userId: user.id,
      status: 'awaiting_confirmation',
      isGift: false,
      giftEmail: null,
      isUpgrade: false,
      currency: 'ILS',
      totalAmount: 70000,
      paymentMethod: 'bank_transfer',
      paymentProofUrl: 'https://videos.xflexacademy.com/payment-proofs/test-proof.jpg',
      termsAcceptedAt: '2026-07-18T08:00:00.000Z',
      termsAcceptedVersion: 'v2',
    } as any;
    vi.mocked(db.getOrderById).mockResolvedValue(order);
    vi.mocked(db.createOrderActivationKeys).mockResolvedValue([
      { id: 116, keyCode: 'XFLEX-TEST1-TEST2-TEST3', packageId: 1 },
    ]);
    vi.mocked(db.confirmOrderPayment).mockResolvedValue({ confirmation: { id: 1, orderId: order.id }, idempotent: false } as any);
    vi.mocked(db.getOrderItems).mockResolvedValue([{ itemType: 'package', packageId: 1 }] as any);
    vi.mocked(db.getPackageById).mockResolvedValue({ id: 1, nameEn: 'Basic Package' } as any);
    vi.mocked(db.getUserById).mockResolvedValue(user as any);
    vi.mocked(db.getUserByEmail).mockResolvedValue(user as any);
    vi.mocked(db.createNotification).mockResolvedValue({ id: 1 } as any);

    const keyConfigurations = [{
      packageId: 1,
      entitlementDays: 45,
      expiresAt: '2026-08-18T23:59:59.999Z',
      configurationNotes: 'Special 45-day entitlement',
    }];
    const result = await createCaller().orders.adminUpdateStatus({
      orderId: 23,
      status: 'completed',
      keyConfigurations,
      financialPayment: {
        paidAt: '2026-07-18T08:00:00.000Z',
        baseAmountIlsMinor: 70000,
        rationale: 'Transfer matched to the receipt.',
      },
    });

    expect(result.activationKeys).toHaveLength(1);
    expect(db.createOrderActivationKeys).toHaveBeenCalledWith({
      order,
      actorType: 'admin',
      actorId: 1,
      configurations: keyConfigurations,
      preserveExistingKeys: false,
    });
    expect(db.confirmOrderPayment).toHaveBeenCalledWith(expect.objectContaining({
      order,
      actorType: 'admin',
      actorId: 1,
      paidAt: '2026-07-18T08:00:00.000Z',
      baseAmountIlsMinor: 70000,
    }));
    expect(db.fulfillPackageEntitlements).not.toHaveBeenCalled();
    expect(db.logOrderStatusHistory).toHaveBeenCalledWith(expect.objectContaining({
      orderId: 23,
      previousStatus: 'awaiting_confirmation',
      newStatus: 'completed',
      actorType: 'admin',
      actorId: 1,
    }));
    expect(dispatchOrderKey).toHaveBeenCalledWith(order.id, { explicit: true });
    expect(drainGenericEmailOutbox).toHaveBeenCalledWith({ limit: 1, ids: [501], eventTypes: ['payment_received'] });
  });

  function prepareRenewal(status: string, confirmed: boolean) {
    const order = { id: 173, userId: user.id, status, transactionPurpose: 'renewal', isUpgrade: false,
      currency: 'ILS', totalAmount: 35000, paymentMethod: 'bank_transfer',
      paymentProofUrl: 'https://videos.xflexacademy.com/payment-proofs/test-proof.jpg',
      termsAcceptedAt: '2026-11-11T11:00:00Z', termsAcceptedVersion: 'v2' } as any;
    vi.mocked(db.getOrderById).mockResolvedValue(order);
    vi.mocked(db.getOrderFulfillmentAuthorization).mockResolvedValue(confirmed ? { id: 67, orderId: 173 } as any : undefined);
    vi.mocked(db.getOrderItems).mockResolvedValue([{ itemType: 'package', packageId: 2 }] as any);
    vi.mocked(db.getPackageById).mockResolvedValue({ id: 2, slug: 'comprehensive', nameEn: 'Comprehensive' } as any);
    vi.mocked(db.getOrderRenewalDetail).mockResolvedValue({ packageId: 2, entitlementDays: 30 } as any);
    vi.mocked(db.getUserById).mockResolvedValue(user as any);
    vi.mocked(db.getUserByEmail).mockResolvedValue(user as any);
    vi.mocked(db.createNotification).mockResolvedValue({ id: 1 } as any);
    vi.mocked(db.createOrderActivationKeys).mockResolvedValue([{ id: 210, packageId: 2, keyCode: 'XFLEX-RETRY' }]);
    return order;
  }

  it('blocks an unused renewal conflict before cash confirmation or key creation', async () => {
    prepareRenewal('awaiting_confirmation', false);
    vi.mocked(db.assertRenewalKeyIssuanceReady).mockRejectedValue(new Error('Unused renewal key #184 from order #109 must be reviewed'));
    await expect(createCaller().orders.adminUpdateStatus({ orderId: 173, status: 'completed', financialPayment: {
      paidAt: '2026-11-11T09:10:00Z', baseAmountIlsMinor: 35000, rationale: 'Matched genuine receipt',
    } })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('#184') });
    expect(db.confirmOrderPayment).not.toHaveBeenCalled();
    expect(db.createOrderActivationKeys).not.toHaveBeenCalled();
    expect(queueOrderKeyDelivery).not.toHaveBeenCalled();
  });

  it('recovers a confirmed renewal without new payment details, cash, entitlement grants or configuration changes', async () => {
    const order = prepareRenewal('completed', true);
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await createCaller().orders.adminUpdateStatus({ orderId: 173, status: 'completed' });
      expect(result.activationKeys).toEqual([{ id: 210, packageId: 2, keyCode: 'XFLEX-RETRY' }]);
    }
    expect(db.confirmOrderPayment).not.toHaveBeenCalled();
    expect(db.updateOrderStatus).not.toHaveBeenCalled();
    expect(db.fulfillPackageEntitlements).not.toHaveBeenCalled();
    expect(db.createOrderActivationKeys).toHaveBeenCalledWith({ order, actorType: 'admin', actorId: 1,
      configurations: [{ packageId: 2, entitlementDays: 30, expiresAt: null, configurationNotes: 'Paid renewal order #173; duration fixed at checkout' }],
      preserveExistingKeys: true });
  });

  it('keeps a late issuance failure recoverable and does not announce a key that was never created', async () => {
    prepareRenewal('awaiting_confirmation', false);
    vi.mocked(db.createOrderActivationKeys).mockRejectedValue(new Error('duplicate active unused package key'));
    await expect(createCaller().orders.adminUpdateStatus({ orderId: 173, status: 'completed', financialPayment: {
      paidAt: '2026-11-11T09:10:00Z', baseAmountIlsMinor: 35000, rationale: 'Matched genuine receipt',
    } })).rejects.toThrow('Payment is confirmed, but key issuance needs a safe retry');
    expect(db.confirmOrderPayment).toHaveBeenCalledTimes(1);
    expect(queueOrderKeyDelivery).not.toHaveBeenCalled();
    expect(db.createNotification).not.toHaveBeenCalled();
  });

  it('hides failed-insert SQL, customer details and generated keys while preserving payment recovery', async () => {
    prepareRenewal('completed', true);
    const cause = new Error('Failed query: insert into registrationKeys values (?)\nparams: private@example.invalid,XFLEX-PRIVATE-KEY', {
      cause: Object.assign(new Error('FOREIGN KEY constraint failed'), {code: 'SQLITE_CONSTRAINT_FOREIGNKEY'}),
    });
    const log = vi.spyOn(logger, 'error').mockImplementation(() => {});
    try {
      vi.mocked(db.createOrderActivationKeys).mockRejectedValueOnce(cause);
      const error = await createCaller().orders.adminUpdateStatus({orderId: 173, status: 'completed'}).catch(value => value);
      expect(error.message).toBe(ORDER_KEY_ISSUANCE_PENDING_MESSAGE);
      const visible = error.message + JSON.stringify(log.mock.calls)
        + formatOrderApprovalError(`Payment is confirmed, but key issuance needs a safe retry: ${cause.message}`, 'ar');
      for (const secret of ['insert into', 'params:', 'private@example.invalid', 'XFLEX-PRIVATE-KEY']) expect(visible).not.toContain(secret);
      expect(log).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({category: 'foreign_key_constraint'}));
      expect(db.confirmOrderPayment).not.toHaveBeenCalled();
      expect(queueOrderKeyDelivery).not.toHaveBeenCalled();
      await createCaller().orders.adminUpdateStatus({orderId: 173, status: 'completed'});
      expect(db.confirmOrderPayment).not.toHaveBeenCalled();
      expect(db.updateOrderStatus).not.toHaveBeenCalled();
    } finally { log.mockRestore(); }
  });

  it('returns the saved approval and key with a visible warning when queueing fails', async () => {
    prepareRenewal('completed', true);
    vi.mocked(dispatchOrderKey).mockResolvedValueOnce({ emailId: null, supportStatus: 'delivered', busy: false });
    const result = await createCaller().orders.adminUpdateStatus({ orderId: 173, status: 'completed' });
    expect(result).toMatchObject({ keyDeliveryQueued: false, keySupportDelivered: true, activationKeys: [{ keyCode: 'XFLEX-RETRY' }] });
    expect(db.confirmOrderPayment).not.toHaveBeenCalled();
    expect(drainGenericEmailOutbox).not.toHaveBeenCalled();
  });

  it('keeps delivery queued if the immediate drain fails', async () => {
    prepareRenewal('completed', true);
    vi.mocked(drainGenericEmailOutbox).mockRejectedValueOnce(new Error('Provider outage'));
    const result = await createCaller().orders.adminUpdateStatus({ orderId: 173, status: 'completed' });
    expect(result.keyDeliveryQueued).toBe(true);
    expect(db.confirmOrderPayment).not.toHaveBeenCalled();
  });

  it.each(['key_manager', 'finance_manager'])('lets %s request delivery without approving or creating another key', async role => {
    prepareRenewal('completed', true);
    vi.mocked(db.getAdminByEmail).mockResolvedValue(null as any);
    vi.mocked(db.hasAnyRole).mockImplementation(async (_id, roles) => roles.includes(role));
    await createCaller({ ...user, isStaff: true }).orders.adminResendKey({ orderId: 173 });
    expect(queueOrderKeyDelivery).toHaveBeenCalledWith(173, true);
    expect(db.logAdminAction).toHaveBeenCalledWith(user.id, user.id, 'request_resend_order_activation_key', { orderId: 173, actorType: 'staff' });
    expect(db.createOrderActivationKeys).not.toHaveBeenCalled();
    expect(db.confirmOrderPayment).not.toHaveBeenCalled();
  });

  it.each(['key_manager', 'finance_manager'])('lets %s recover missing channels without resending accepted mail or recording cash', async role => {
    prepareRenewal('completed', true);
    vi.mocked(db.getAdminByEmail).mockResolvedValue(null as any);
    vi.mocked(db.hasAnyRole).mockImplementation(async (_id, roles) => roles.includes(role));
    vi.mocked(getOrderKeyDeliveryDetails).mockResolvedValue({ blockReason: null } as any);
    await createCaller({ ...user, isStaff: true }).orders.adminRecoverKeyDelivery({ orderId: 173 });
    expect(dispatchOrderKey).toHaveBeenCalledWith(173, { explicit: true });
    expect(queueOrderKeyDelivery).not.toHaveBeenCalled();
    expect(db.createOrderActivationKeys).not.toHaveBeenCalled();
    expect(db.confirmOrderPayment).not.toHaveBeenCalled();
    expect(db.logAdminAction).toHaveBeenCalledWith(user.id, user.id, 'recover_order_key_delivery', { orderId: 173, actorType: 'staff' });
  });

  it('rejects recovery of a redeemed key without dispatching either channel', async () => {
    vi.mocked(getOrderKeyDeliveryDetails).mockResolvedValue({ blockReason: 'Only active, unused keys within their redemption deadline can be sent.' } as any);
    await expect(createCaller().orders.adminRecoverKeyDelivery({ orderId: 173 })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(dispatchOrderKey).not.toHaveBeenCalled();
  });

  it('does not reapprove a historical completed order without immutable confirmation', async () => {
    prepareRenewal('completed', false);
    await expect(createCaller().orders.adminUpdateStatus({ orderId: 173, status: 'completed' })).rejects.toMatchObject({ code: 'CONFLICT', message: expect.stringContaining('historical') });
    expect(db.confirmOrderPayment).not.toHaveBeenCalled();
    expect(db.createOrderActivationKeys).not.toHaveBeenCalled();
  });

  it('passes request evidence into activation auditing', async () => {
    vi.mocked(db.activatePackageKey).mockResolvedValue({ success: false, message: 'Blocked' } as any);

    await createCaller().packageKeys.activateKey({ keyCode: 'XFLEX-TEST1-TEST2-TEST3' });

    expect(db.activatePackageKey).toHaveBeenCalledWith(
      'XFLEX-TEST1-TEST2-TEST3',
      user.email,
      user.id,
      { ipAddress: '203.0.113.10', userAgent: 'Activation Route Test' },
    );
  });

  it('allows a full admin to generate an unassigned key without weakening activation gates', async () => {
    vi.mocked(db.createPackageKey).mockResolvedValue({ id: 200, keyCode: 'XFLEX-UNASSIGNED' } as any);

    await createCaller().packageKeys.generateKey({
      packageId: 1,
      keyKind: 'fresh',
      purpose: 'commercial',
    });

    expect(db.createPackageKey).toHaveBeenCalledWith(expect.objectContaining({
      packageId: 1,
      email: null,
      assignedAt: null,
      assignedByType: null,
      assignedById: null,
      activationPolicy: 'order_required',
    }));
  });

  it('allows a full admin to prepare a commercial fresh key that still requires an order', async () => {
    vi.mocked(db.createPackageKey).mockResolvedValue({ id: 201, keyCode: 'XFLEX-ADMIN-FRESH' } as any);

    await createCaller().packageKeys.generateKey({
      packageId: 1,
      email: user.email,
      keyKind: 'fresh',
      purpose: 'commercial',
    });

    expect(db.createPackageKey).toHaveBeenCalledWith(expect.objectContaining({
      packageId: 1,
      email: user.email,
      isRenewal: false,
      isUpgrade: false,
      issuancePurpose: 'commercial',
      activationPolicy: 'order_required',
      authorizedByType: 'admin',
      authorizedById: 1,
    }));
  });

  it('refuses to issue a duplicate unused key for the same customer, package, and type', async () => {
    vi.mocked(db.getUnusedMatchingPackageKey).mockResolvedValue({ id: 145, orderId: 55 } as any);

    await expect(createCaller().packageKeys.generateKey({
      packageId: 1,
      email: user.email,
      keyKind: 'fresh',
      purpose: 'commercial',
    })).rejects.toMatchObject({ code: 'CONFLICT' });

    expect(db.createPackageKey).not.toHaveBeenCalled();
  });

  it('allows a full admin to authorize an internal employee renewal without an order', async () => {
    vi.mocked(db.createPackageKey).mockResolvedValue({ id: 202, keyCode: 'XFLEX-EMPLOYEE-RENEWAL' } as any);

    await createCaller().packageKeys.generateKey({
      packageId: 2,
      email: 'batoulbahnag2005@gmail.com',
      keyKind: 'renewal',
      purpose: 'internal',
      authorizationReason: 'Employee package renewal for Batool',
      entitlementDays: 30,
    });

    expect(db.createPackageKey).toHaveBeenCalledWith(expect.objectContaining({
      packageId: 2,
      isRenewal: true,
      isUpgrade: false,
      issuancePurpose: 'internal',
      activationPolicy: 'internal_authorized',
      authorizationReason: 'Employee package renewal for Batool',
      authorizedByType: 'admin',
      authorizedById: 1,
    }));
  });

  it('keeps staff Key Managers renewal-only', async () => {
    const staffUser = { ...user, id: 4, email: 'keys@example.com', isStaff: true };
    vi.mocked(db.getAdminByEmail).mockResolvedValue(null as any);
    vi.mocked(db.hasAnyRole).mockResolvedValue(true);

    await expect(createCaller(staffUser).packageKeys.generateKey({
      packageId: 1,
      email: user.email,
      keyKind: 'fresh',
      purpose: 'commercial',
    })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(db.createPackageKey).not.toHaveBeenCalled();
  });

  it('requires an authorization reason for internal and compensation keys', async () => {
    await expect(createCaller().packageKeys.generateKey({
      packageId: 2,
      email: user.email,
      keyKind: 'renewal',
      purpose: 'internal',
    })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(db.createPackageKey).not.toHaveBeenCalled();
  });

  it('allows the authorized finance owner to approve without an optional receipt', async () => {
    vi.mocked(db.getPackageById).mockResolvedValue({id:1,slug:'basic',nameEn:'Basic'} as any);
    const order = {
      id: 24,
      userId: user.id,
      status: 'pending',
      isGift: false,
      giftEmail: null,
      isUpgrade: false,
      currency: 'ILS',
      totalAmount: 70000,
      paymentMethod: 'bank_transfer',
      paymentProofUrl: null,
      termsAcceptedAt: '2026-07-18T08:00:00.000Z',
      termsAcceptedVersion: 'v2',
    } as any;
    vi.mocked(db.getOrderById).mockResolvedValue(order);

    await expect(createCaller().orders.adminUpdateStatus({
      orderId: order.id,
      status: 'completed',
      keyConfigurations: [{ packageId: 1, entitlementDays: 30 }],
      financialPayment: {
        paidAt: '2026-07-18T08:00:00.000Z',
        baseAmountIlsMinor: 70000,
        rationale: 'Payment verified directly by owner without an attached receipt.',
      },
    })).resolves.toMatchObject({ activationKeys: expect.any(Array) });
    expect(db.confirmOrderPayment).toHaveBeenCalledWith(expect.objectContaining({ order, actorType: 'admin', actorId: 1 }));
    expect(db.createOrderActivationKeys).toHaveBeenCalled();
  });

  it('accepts a legacy USD-marked order as the canonical ILS amount without exchange-rate input', async () => {
    const order = {
      id: 29,
      userId: user.id,
      status: 'awaiting_confirmation',
      isGift: false,
      giftEmail: null,
      isUpgrade: false,
      currency: 'USD',
      totalAmount: 20000,
      paymentMethod: 'bank_transfer',
      paymentProofUrl: 'https://videos.xflexacademy.com/payment-proofs/test-proof.jpg',
      termsAcceptedAt: '2026-07-18T08:00:00.000Z',
      termsAcceptedVersion: 'v2',
    } as any;
    vi.mocked(db.getOrderById).mockResolvedValue(order);
    vi.mocked(db.getOrderItems).mockResolvedValue([{ itemType: 'package', packageId: 1 }] as any);
    vi.mocked(db.getPackageById).mockResolvedValue({ id: 1, slug: 'basic', nameEn: 'Basic Package' } as any);
    vi.mocked(db.createOrderActivationKeys).mockResolvedValue([
      { id: 290, keyCode: 'XFLEX-LEGACY-ILS-TEST', packageId: 1 },
    ]);
    vi.mocked(db.confirmOrderPayment).mockResolvedValue({ confirmation: { id: 29, orderId: order.id }, idempotent: false } as any);

    await expect(createCaller().orders.adminUpdateStatus({
      orderId: order.id,
      status: 'completed',
      keyConfigurations: [{ packageId: 1, entitlementDays: 30 }],
      financialPayment: {
        paidAt: '2026-07-18T08:00:00.000Z',
        baseAmountIlsMinor: 70000,
        rationale: 'Transfer matched to the receipt.',
      },
    })).resolves.toMatchObject({ activationKeys: [{ id: 290 }] });

    expect(db.createOrderActivationKeys).toHaveBeenCalledOnce();
    expect(db.confirmOrderPayment).toHaveBeenCalledWith(expect.objectContaining({
      order,
      baseAmountIlsMinor: 70000,
    }));
  });

  it('does not let a key manager with the finance_clerk role recognize cash', async () => {
    const staffUser = { ...user, id: 4, email: 'keys@example.com', isStaff: true };
    vi.mocked(db.getAdminByEmail).mockResolvedValue(null as any);
    vi.mocked(db.hasAnyRole).mockImplementation(async (_userId, roles) => (
      roles.includes('key_manager') || roles.includes('finance_clerk')
    ));
    vi.mocked(db.getOrderById).mockResolvedValue({
      id: 31, userId: user.id, status: 'awaiting_confirmation', totalAmount: 12500,
      currency: 'ILS', paymentMethod: 'bank_transfer', paymentProofUrl: 'https://videos.xflexacademy.com/payment-proofs/31.jpg',
      termsAcceptedAt: '2026-07-18T08:00:00.000Z', termsAcceptedVersion: 'v2',
    } as any);

    await expect(createCaller(staffUser).orders.adminUpdateStatus({
      orderId: 31,
      status: 'completed',
      keyConfigurations: [{ packageId: 1, entitlementDays: 30 }],
      financialPayment: {
        paidAt: '2026-07-18T08:00:00.000Z', baseAmountIlsMinor: 12500,
        rationale: 'Transfer matched to the receipt.',
      },
    })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(db.createOrderActivationKeys).not.toHaveBeenCalled();
    expect(db.confirmOrderPayment).not.toHaveBeenCalled();
  });

  it('does not treat a generic admin as the finance owner', async () => {
    vi.mocked(db.getAdminByEmail).mockResolvedValue({ id: 2, email: user.email, name: 'Generic Admin' } as any);
    vi.mocked(db.isFinanceOwnerAdmin).mockResolvedValue(false);
    vi.mocked(db.hasAnyRole).mockResolvedValue(false);
    vi.mocked(db.getOrderById).mockResolvedValue({
      id: 33, userId: user.id, status: 'awaiting_confirmation', totalAmount: 70000,
      currency: 'ILS', paymentMethod: 'bank_transfer', paymentProofUrl: 'https://videos.xflexacademy.com/payment-proofs/33.jpg',
      termsAcceptedAt: '2026-07-18T08:00:00.000Z', termsAcceptedVersion: 'v2',
    } as any);

    await expect(createCaller().orders.adminUpdateStatus({
      orderId: 33,
      status: 'completed',
      keyConfigurations: [{ packageId: 1, entitlementDays: 30 }],
      financialPayment: {
        paidAt: '2026-07-18T08:00:00.000Z', baseAmountIlsMinor: 70000,
        rationale: 'Transfer matched to the receipt.',
      },
    })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect(db.createOrderActivationKeys).not.toHaveBeenCalled();
    expect(db.confirmOrderPayment).not.toHaveBeenCalled();
  });

  it('lets a finance manager confirm payment without granting key-manager status powers', async () => {
    const financeManager = { ...user, id: 8, email: 'finance@example.com', isStaff: true };
    vi.mocked(db.getAdminByEmail).mockResolvedValue(null as any);
    vi.mocked(db.hasAnyRole).mockImplementation(async (_userId, roles) => roles.includes('finance_manager'));
    const order = {
      id: 34, userId: user.id, status: 'awaiting_confirmation', totalAmount: 70000,
      currency: 'ILS', isUpgrade: false, paymentMethod: 'bank_transfer',
      paymentProofUrl: 'https://videos.xflexacademy.com/payment-proofs/34.jpg',
      termsAcceptedAt: '2026-07-18T08:00:00.000Z', termsAcceptedVersion: 'v2',
    } as any;
    vi.mocked(db.getOrderById).mockResolvedValue(order);
    vi.mocked(db.getOrderItems).mockResolvedValue([{ itemType: 'package', packageId: 1 }] as any);
    vi.mocked(db.getPackageById).mockResolvedValue({ id: 1, nameEn: 'Basic Package' } as any);
    vi.mocked(db.createOrderActivationKeys).mockResolvedValue([{ id: 340, keyCode: 'XFLEX-FINANCE-MANAGER', packageId: 1 }]);
    vi.mocked(db.confirmOrderPayment).mockResolvedValue({ confirmation: { id: 34 }, idempotent: false } as any);
    vi.mocked(db.getUserById).mockResolvedValue(user as any);
    vi.mocked(db.getUserByEmail).mockResolvedValue(user as any);

    await expect(createCaller(financeManager).orders.adminUpdateStatus({
      orderId: order.id,
      status: 'completed',
      keyConfigurations: [{ packageId: 1, entitlementDays: 30 }],
      financialPayment: {
        paidAt: '2026-07-18T08:00:00.000Z', baseAmountIlsMinor: 70000,
        rationale: 'Transfer matched to the receipt.',
      },
    })).resolves.toMatchObject({ activationKeys: [{ id: 340 }] });

    expect(db.confirmOrderPayment).toHaveBeenCalledWith(expect.objectContaining({
      actorType: 'staff',
      actorId: financeManager.id,
    }));

    await expect(createCaller(financeManager).orders.adminUpdateStatus({
      orderId: order.id,
      status: 'cancelled',
    })).rejects.toMatchObject({ code: 'BAD_REQUEST' }); // Cancellation now requires the explicit reviewed version, confirmation and reason.
  });

  it('does not re-recognize a legacy completed order as a new cash event', async () => {
    vi.mocked(db.getOrderById).mockResolvedValue({ id: 32, userId: user.id, status: 'completed' } as any);
    await expect(createCaller().orders.adminUpdateStatus({
      orderId: 32,
      status: 'completed',
      financialPayment: {
        paidAt: '2026-07-18T08:00:00.000Z', baseAmountIlsMinor: 12500,
        rationale: 'Transfer matched to the receipt.',
      },
    })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect(db.confirmOrderPayment).not.toHaveBeenCalled();
  });

  it('requires the key manager to select a duration before issuing an order key', async () => {
    vi.mocked(db.getOrderById).mockResolvedValue({
      id: 25,
      userId: user.id,
      status: 'awaiting_confirmation',
      termsAcceptedAt: '2026-07-18T08:00:00.000Z',
      termsAcceptedVersion: 'v2',
      paymentMethod: 'bank_transfer',
      paymentProofUrl: 'https://videos.xflexacademy.com/payment-proofs/test-proof.jpg',
    } as any);

    await expect(createCaller().orders.adminUpdateStatus({
      orderId: 25,
      status: 'completed',
    })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(db.createOrderActivationKeys).not.toHaveBeenCalled();
  });

  it('allows key managers to edit only the safe configuration fields through the audited route', async () => {
    vi.mocked(db.updateUnusedPackageKeyConfiguration).mockResolvedValue({ id: 116, entitlementDays: 60 } as any);

    await createCaller().packageKeys.updateUnusedKey({
      id: 116,
      entitlementDays: 60,
      expiresAt: null,
      configurationNotes: 'Extended before activation',
    });

    expect(db.updateUnusedPackageKeyConfiguration).toHaveBeenCalledWith({
      keyId: 116,
      entitlementDays: 60,
      expiresAt: null,
      configurationNotes: 'Extended before activation',
      actorType: 'admin',
      actorId: 1,
    });
  });

  it('records the assigning actor when inventory is bound to a customer', async () => {
    vi.mocked(db.assignPackageKey).mockResolvedValue({ id: 200, email: user.email } as any);

    await createCaller().packageKeys.assignKey({ id: 200, email: user.email });

    expect(db.assignPackageKey).toHaveBeenCalledWith({
      keyId: 200,
      email: user.email,
      assignedByType: 'admin',
      assignedById: 1,
    });
  });
});
