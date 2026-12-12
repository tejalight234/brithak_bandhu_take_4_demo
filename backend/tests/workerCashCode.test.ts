import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { apiRouter } from '../src/routes/api.ts';
import { issuePhoneSessionToken } from '../src/services/loginOtpService.ts';
import {
  _resetCashPaymentServiceForTests,
  autoLockExpiredPayerConfirmations,
  cancelPendingCashPaymentRequest,
  confirmCashPaymentByPayer,
  createPendingCashPaymentRequest,
  generateTransactionWorkerCode,
  listAllCashPaymentsForAdmin,
  listCashAuditLogsForAdmin,
  listCashPaymentsForPayer,
  listCashPaymentsForWorker,
  PAYER_REVERSAL_WINDOW_MS,
  processDueCashPaymentJobs,
  reverseCashPaymentConfirmation,
  verifyTransactionWorkerCode,
} from '../src/services/cashPaymentService.ts';

test('Tests A, B, D, E, I, J (Builder): Code generation & verification NEVER auto-confirm; explicit payer confirm starts exact 2h window on single canonical tx', () => {
  _resetCashPaymentServiceForTests(':memory:');
  const t0 = Date.parse('2026-12-11T10:00:00.000Z');

  // Stage 1: Builder creates pending cash payment request
  const reqRes = createPendingCashPaymentRequest({
    payerId: 'builder-uid-01',
    payerName: 'Horizon Infra Builders',
    payerRole: 'builder',
    workerId: 'worker-uid-01',
    workerName: 'Ramesh Kumar',
    siteId: 'site-horizon-b',
    siteName: 'Horizon Heights Tower B',
    amountInr: 1900,
    idempotencyKey: 'idem-builder-flow-1',
    isDemo: false,
    nowMs: t0,
  });
  assert.equal(reqRes.ok, true);
  if (!reqRes.ok) return;
  const canonicalId = reqRes.transaction.id;
  const canonicalRef = reqRes.transaction.transactionReference;
  assert.equal(reqRes.transaction.status, 'PENDING_CASH_HANDOVER');
  assert.equal(reqRes.transaction.payerRole, 'builder');
  assert.equal(reqRes.transaction.paymentMethod, 'CASH');
  assert.equal(reqRes.transaction.workerConfirmedAt, null);
  assert.equal(reqRes.transaction.payerConfirmedAt, null);

  // Idempotent replay returns exact same canonical transaction
  const replay = createPendingCashPaymentRequest({
    payerId: 'builder-uid-01',
    payerName: 'Horizon Infra Builders',
    payerRole: 'builder',
    workerId: 'worker-uid-01',
    workerName: 'Ramesh Kumar',
    siteId: 'site-horizon-b',
    siteName: 'Horizon Heights Tower B',
    amountInr: 1900,
    idempotencyKey: 'idem-builder-flow-1',
    isDemo: false,
    nowMs: t0 + 1000,
  });
  assert.equal(replay.ok, true);
  if (replay.ok) {
    assert.equal(replay.idempotentReplay, true);
    assert.equal(replay.transaction.id, canonicalId);
  }

  // Attempting Stage 4 confirm BEFORE code verification MUST fail (409 CODE_VERIFICATION_REQUIRED)
  const prematureConfirm = confirmCashPaymentByPayer({
    transactionId: canonicalId,
    payerId: 'builder-uid-01',
    payerRole: 'builder',
    isDemo: false,
    nowMs: t0 + 5000,
  });
  assert.equal(prematureConfirm.ok, false);
  if (!prematureConfirm.ok) {
    assert.equal(prematureConfirm.statusCode, 409);
    assert.equal(prematureConfirm.codeError, 'CODE_VERIFICATION_REQUIRED');
  }

  // TEST A: Worker generates 6-digit string code preserving leading zeros ("004219")
  // -> MUST NOT confirm payment; status MUST remain PENDING_CASH_HANDOVER
  const codeRes = generateTransactionWorkerCode({
    transactionId: canonicalId,
    workerId: 'worker-uid-01',
    actorUid: 'worker-uid-01',
    isDemo: false,
    nowMs: t0 + 30_000,
    testCodeOverride: '004219',
  });
  assert.equal(codeRes.ok, true);
  if (!codeRes.ok) return;
  assert.equal(codeRes.code, '004219');
  assert.equal(codeRes.transactionId, canonicalId);

  const afterGenWorker = listCashPaymentsForWorker('worker-uid-01', { isDemo: false });
  const afterGenBuilder = listCashPaymentsForPayer('builder-uid-01', {
    isDemo: false,
    payerRole: 'builder',
  });
  assert.equal(afterGenWorker.length, 1);
  assert.equal(afterGenBuilder.length, 1);
  assert.equal(afterGenWorker[0].id, canonicalId);
  assert.equal(afterGenBuilder[0].id, canonicalId);
  assert.equal(afterGenWorker[0].status, 'PENDING_CASH_HANDOVER');
  assert.equal(afterGenBuilder[0].status, 'PENDING_CASH_HANDOVER');
  assert.equal(afterGenWorker[0].workerConfirmedAt, null);
  assert.equal(afterGenWorker[0].workerResponse, null);
  assert.equal(afterGenWorker[0].payerConfirmedAt, null);

  // TEST B: Builder verifies 6-digit code ("004219")
  // -> Status MUST become CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION (NOT confirmed, NO 2-hour window!)
  const verifyRes = verifyTransactionWorkerCode({
    transactionId: canonicalId,
    payerId: 'builder-uid-01',
    payerRole: 'builder',
    code: '004219',
    expectedWorkerId: 'worker-uid-01',
    isDemo: false,
    nowMs: t0 + 90_000,
  });
  assert.equal(verifyRes.ok, true);
  if (!verifyRes.ok) return;
  assert.equal(verifyRes.transaction.id, canonicalId);
  assert.equal(verifyRes.transaction.transactionReference, canonicalRef);
  assert.equal(verifyRes.transaction.status, 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION');
  assert.ok(verifyRes.transaction.codeVerifiedAt);
  assert.equal(verifyRes.transaction.payerConfirmedAt, null);
  assert.equal(verifyRes.transaction.reversalDeadlineAt, null);
  assert.equal(verifyRes.transaction.workerConfirmedAt, null);
  assert.equal(verifyRes.transaction.workerResponse, null);

  // TEST D: If Builder does NOT click Confirm Cash Payment even 5 hours later,
  // transaction MUST remain CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION (never auto-confirms or auto-locks)
  const autoLockedEarly = autoLockExpiredPayerConfirmations(t0 + 5 * 3_600_000);
  assert.equal(autoLockedEarly, 0);
  const stillAwaiting = listCashPaymentsForPayer('builder-uid-01', {
    isDemo: false,
    payerRole: 'builder',
    nowMs: t0 + 5 * 3_600_000,
  });
  assert.equal(stillAwaiting[0].status, 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION');
  assert.equal(stillAwaiting[0].payerConfirmedAt, null);

  // TEST E: Builder explicitly confirms cash payment -> PAYER_CONFIRMED_REVERSIBLE + exact 2h deadline
  const confirmTimeMs = t0 + 120_000;
  const confirmRes = confirmCashPaymentByPayer({
    transactionId: canonicalId,
    payerId: 'builder-uid-01',
    payerRole: 'builder',
    isDemo: false,
    nowMs: confirmTimeMs,
  });
  assert.equal(confirmRes.ok, true);
  if (!confirmRes.ok) return;
  assert.equal(confirmRes.transaction.id, canonicalId);
  assert.equal(confirmRes.transaction.transactionReference, canonicalRef);
  assert.equal(confirmRes.transaction.status, 'PAYER_CONFIRMED_REVERSIBLE');
  assert.equal(confirmRes.transaction.payerConfirmedAt, new Date(confirmTimeMs).toISOString());
  assert.equal(
    confirmRes.transaction.reversalDeadlineAt,
    new Date(confirmTimeMs + PAYER_REVERSAL_WINDOW_MS).toISOString(),
  );
  assert.equal(confirmRes.transaction.canReverse, true);
  assert.equal(confirmRes.transaction.reversalRemainingSeconds, 7200);
  // Worker NEVER falsely marked as having confirmed payment
  assert.equal(confirmRes.transaction.workerConfirmedAt, null);
  assert.equal(confirmRes.transaction.workerResponse, null);

  // Duplicate payer confirmation MUST be rejected (409)
  const dupConfirm = confirmCashPaymentByPayer({
    transactionId: canonicalId,
    payerId: 'builder-uid-01',
    payerRole: 'builder',
    isDemo: false,
    nowMs: confirmTimeMs + 1000,
  });
  assert.equal(dupConfirm.ok, false);
  if (!dupConfirm.ok) assert.equal(dupConfirm.statusCode, 409);

  // TESTS I & J: Builder & Worker portals share exact canonical ID, reference, and synchronized state
  const builderList = listCashPaymentsForPayer('builder-uid-01', {
    isDemo: false,
    payerRole: 'builder',
    nowMs: confirmTimeMs + 60_000,
  });
  const workerList = listCashPaymentsForWorker('worker-uid-01', {
    isDemo: false,
    nowMs: confirmTimeMs + 60_000,
  });
  assert.equal(builderList.length, 1);
  assert.equal(workerList.length, 1);
  assert.equal(builderList[0].id, canonicalId);
  assert.equal(workerList[0].id, canonicalId);
  assert.equal(builderList[0].transactionReference, canonicalRef);
  assert.equal(workerList[0].transactionReference, canonicalRef);
  assert.equal(builderList[0].status, 'PAYER_CONFIRMED_REVERSIBLE');
  assert.equal(workerList[0].status, 'PAYER_CONFIRMED_REVERSIBLE');
  assert.equal(workerList[0].workerConfirmedAt, null);
});

test('Tests C, F: Contractor full workflow + Reversal within 2-hour window preserves full audit history', () => {
  _resetCashPaymentServiceForTests(':memory:');
  const t0 = Date.parse('2026-12-11T11:00:00.000Z');

  // TEST C: Contractor initiates cash payment
  const contractorReq = createPendingCashPaymentRequest({
    payerId: 'contractor-uid-01',
    payerName: 'Sharma Civil Contractors',
    payerRole: 'contractor',
    workerId: 'worker-uid-02',
    workerName: 'Babu Lal (Dihadi)',
    siteId: 'site-metro-phase2',
    siteName: 'Metro Connector Pillar 14',
    amountInr: 1300,
    isDemo: false,
    nowMs: t0,
  });
  assert.equal(contractorReq.ok, true);
  if (!contractorReq.ok) return;
  const txId = contractorReq.transaction.id;
  assert.equal(contractorReq.transaction.payerRole, 'contractor');
  assert.equal(contractorReq.transaction.status, 'PENDING_CASH_HANDOVER');

  // Worker generates code with multiple leading zeros ("000789")
  const codeRes = generateTransactionWorkerCode({
    transactionId: txId,
    workerId: 'worker-uid-02',
    actorUid: 'worker-uid-02',
    isDemo: false,
    nowMs: t0 + 15_000,
    testCodeOverride: '000789',
  });
  assert.equal(codeRes.ok, true);
  if (!codeRes.ok) return;
  assert.equal(codeRes.code, '000789');

  // Contractor verifies code -> CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION (NOT confirmed!)
  const verifyRes = verifyTransactionWorkerCode({
    transactionId: txId,
    payerId: 'contractor-uid-01',
    payerRole: 'contractor',
    code: '000789',
    isDemo: false,
    nowMs: t0 + 45_000,
  });
  assert.equal(verifyRes.ok, true);
  if (!verifyRes.ok) return;
  assert.equal(verifyRes.transaction.status, 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION');
  assert.equal(verifyRes.transaction.payerConfirmedAt, null);

  // Contractor explicitly confirms -> PAYER_CONFIRMED_REVERSIBLE
  const confirmMs = t0 + 60_000;
  const confirmRes = confirmCashPaymentByPayer({
    transactionId: txId,
    payerId: 'contractor-uid-01',
    payerRole: 'contractor',
    isDemo: false,
    nowMs: confirmMs,
  });
  assert.equal(confirmRes.ok, true);
  if (!confirmRes.ok) return;
  assert.equal(confirmRes.transaction.status, 'PAYER_CONFIRMED_REVERSIBLE');
  assert.equal(confirmRes.transaction.payerRole, 'contractor');

  // Unauthorized payer attempting reversal MUST be rejected (403)
  const wrongReverser = reverseCashPaymentConfirmation({
    transactionId: txId,
    payerId: 'builder-impostor',
    payerRole: 'builder',
    reason: 'Unauthorized attempt',
    isDemo: false,
    nowMs: confirmMs + 10 * 60_000,
  });
  assert.equal(wrongReverser.ok, false);
  if (!wrongReverser.ok) assert.equal(wrongReverser.statusCode, 403);

  // TEST F: Contractor reverses payment confirmation 45 minutes later (within 2h window)
  const reverseMs = confirmMs + 45 * 60_000;
  const revRes = reverseCashPaymentConfirmation({
    transactionId: txId,
    payerId: 'contractor-uid-01',
    payerRole: 'contractor',
    reason: 'Shift overtime recalculated before final cash settlement.',
    isDemo: false,
    nowMs: reverseMs,
  });
  assert.equal(revRes.ok, true);
  if (!revRes.ok) return;
  assert.equal(revRes.transaction.id, txId);
  assert.equal(revRes.transaction.status, 'REVERSED');
  assert.equal(revRes.transaction.reversedAt, new Date(reverseMs).toISOString());
  assert.equal(
    revRes.transaction.reversalReason,
    'Shift overtime recalculated before final cash settlement.',
  );
  // Original payerConfirmedAt & history preserved (record NOT deleted)
  assert.equal(revRes.transaction.payerConfirmedAt, new Date(confirmMs).toISOString());
  assert.equal(revRes.transaction.canReverse, false);

  // Duplicate reversal MUST fail (409 ALREADY_REVERSED)
  const dupRev = reverseCashPaymentConfirmation({
    transactionId: txId,
    payerId: 'contractor-uid-01',
    payerRole: 'contractor',
    isDemo: false,
    nowMs: reverseMs + 1000,
  });
  assert.equal(dupRev.ok, false);
  if (!dupRev.ok) {
    assert.equal(dupRev.statusCode, 409);
    assert.equal(dupRev.codeError, 'ALREADY_REVERSED');
  }

  // Both Contractor & Worker portals immediately see REVERSED on same canonical ID
  const contractorLedger = listCashPaymentsForPayer('contractor-uid-01', {
    isDemo: false,
    payerRole: 'contractor',
    nowMs: reverseMs + 5000,
  });
  const workerLedger = listCashPaymentsForWorker('worker-uid-02', {
    isDemo: false,
    nowMs: reverseMs + 5000,
  });
  assert.equal(contractorLedger.length, 1);
  assert.equal(workerLedger.length, 1);
  assert.equal(contractorLedger[0].id, txId);
  assert.equal(workerLedger[0].id, txId);
  assert.equal(contractorLedger[0].status, 'REVERSED');
  assert.equal(workerLedger[0].status, 'REVERSED');

  // Complete audit trail preserved
  const logs = listCashAuditLogsForAdmin(txId);
  const eventTypes = logs.map((l) => l.eventType);
  assert.ok(eventTypes.includes('CASH_REQUEST_CREATED'));
  assert.ok(eventTypes.includes('WORKER_CODE_GENERATED'));
  assert.ok(eventTypes.includes('WORKER_CODE_VERIFIED'));
  assert.ok(eventTypes.includes('PAYER_CONFIRMED_CASH_PAYMENT'));
  assert.ok(eventTypes.includes('PAYER_REVERSED_CONFIRMATION'));
});

test('Tests G & H: Automatic LOCK after 2 hours and backend rejection of late reversal or modification', () => {
  _resetCashPaymentServiceForTests(':memory:');
  const t0 = Date.parse('2026-12-11T12:00:00.000Z');

  // Create two Builder transactions to test BOTH automatic lock on late reversal (Test G)
  // AND automatic lock on read/scheduler after 2h (Test H)
  const makeConfirmedTx = (suffix: string) => {
    const req = createPendingCashPaymentRequest({
      payerId: 'builder-lock-01',
      payerName: 'Apex Lock Builders',
      payerRole: 'builder',
      workerId: `worker-lock-${suffix}`,
      workerName: `Worker ${suffix}`,
      siteId: 'site-lock',
      siteName: 'Tower Lock',
      amountInr: 1000,
      isDemo: false,
      nowMs: t0,
    });
    assert.equal(req.ok, true);
    if (!req.ok) throw new Error('create failed');
    const code = generateTransactionWorkerCode({
      transactionId: req.transaction.id,
      workerId: `worker-lock-${suffix}`,
      actorUid: `worker-lock-${suffix}`,
      isDemo: false,
      nowMs: t0 + 5_000,
      testCodeOverride: '012345',
    });
    assert.equal(code.ok, true);
    const ver = verifyTransactionWorkerCode({
      transactionId: req.transaction.id,
      payerId: 'builder-lock-01',
      payerRole: 'builder',
      code: '012345',
      isDemo: false,
      nowMs: t0 + 10_000,
    });
    assert.equal(ver.ok, true);
    const conf = confirmCashPaymentByPayer({
      transactionId: req.transaction.id,
      payerId: 'builder-lock-01',
      payerRole: 'builder',
      isDemo: false,
      nowMs: t0 + 20_000,
    });
    assert.equal(conf.ok, true);
    if (!conf.ok) throw new Error('confirm failed');
    return conf.transaction;
  };

  const txG = makeConfirmedTx('G');
  const txH = makeConfirmedTx('H');
  const confirmMs = t0 + 20_000;
  const afterTwoHoursMs = confirmMs + PAYER_REVERSAL_WINDOW_MS + 1000; // +2h 1s

  // TEST G: Payer attempts reversal 1 second AFTER the 2-hour window expires -> rejected + locked
  const lateRev = reverseCashPaymentConfirmation({
    transactionId: txG.id,
    payerId: 'builder-lock-01',
    payerRole: 'builder',
    reason: 'Late reversal attempt',
    isDemo: false,
    nowMs: afterTwoHoursMs,
  });
  assert.equal(lateRev.ok, false);
  if (!lateRev.ok) {
    assert.equal(lateRev.statusCode, 409);
    assert.ok(
      lateRev.codeError === 'TRANSACTION_LOCKED' ||
        lateRev.codeError === 'REVERSAL_WINDOW_EXPIRED',
    );
  }

  // TEST H: Both txG and txH are automatically LOCKED once server time passes 2 hours
  const workerHList = listCashPaymentsForWorker('worker-lock-H', {
    isDemo: false,
    nowMs: afterTwoHoursMs,
  });
  const builderList = listCashPaymentsForPayer('builder-lock-01', {
    isDemo: false,
    payerRole: 'builder',
    nowMs: afterTwoHoursMs,
  });
  assert.equal(workerHList[0].status, 'LOCKED');
  assert.ok(workerHList[0].lockedAt);
  assert.equal(workerHList[0].canReverse, false);
  assert.equal(workerHList[0].reversalRemainingSeconds, 0);
  assert.equal(builderList.length, 2);
  assert.ok(builderList.every((t) => t.status === 'LOCKED'));

  // Cancel, re-confirm, and reverse are ALL rejected once LOCKED
  const cancelLocked = cancelPendingCashPaymentRequest({
    transactionId: txH.id,
    payerId: 'builder-lock-01',
    isDemo: false,
    nowMs: afterTwoHoursMs,
  });
  assert.equal(cancelLocked.ok, false);
  if (!cancelLocked.ok) assert.equal(cancelLocked.statusCode, 409);

  const logsH = listCashAuditLogsForAdmin(txH.id);
  assert.ok(logsH.some((l) => l.eventType === 'AUTO_LOCKED_AFTER_REVERSAL_WINDOW'));
});

test('Security & Integrity: Reject incorrect code, 5-attempt lockout, expired code, reused code, transaction mismatch, wrong worker & wrong payer', () => {
  _resetCashPaymentServiceForTests(':memory:');
  const t0 = Date.parse('2026-12-11T13:00:00.000Z');

  const txA = createPendingCashPaymentRequest({
    payerId: 'builder-sec-01',
    payerName: 'Builder Alpha',
    payerRole: 'builder',
    workerId: 'worker-sec-01',
    workerName: 'Suresh Verma',
    siteId: 'site-a',
    siteName: 'Site Alpha',
    amountInr: 900,
    isDemo: false,
    nowMs: t0,
  });
  const txB = createPendingCashPaymentRequest({
    payerId: 'contractor-sec-01',
    payerName: 'Contractor Beta',
    payerRole: 'contractor',
    workerId: 'worker-sec-01',
    workerName: 'Suresh Verma',
    siteId: 'site-b',
    siteName: 'Site Beta',
    amountInr: 1100,
    isDemo: false,
    nowMs: t0 + 1000,
  });
  assert.equal(txA.ok, true);
  assert.equal(txB.ok, true);
  if (!txA.ok || !txB.ok) return;

  // Wrong worker cannot generate code
  const wrongWorker = generateTransactionWorkerCode({
    transactionId: txA.transaction.id,
    workerId: 'worker-impostor',
    actorUid: 'worker-impostor',
    isDemo: false,
    nowMs: t0 + 2000,
  });
  assert.equal(wrongWorker.ok, false);
  if (!wrongWorker.ok) assert.equal(wrongWorker.statusCode, 403);

  const codeA = generateTransactionWorkerCode({
    transactionId: txA.transaction.id,
    workerId: 'worker-sec-01',
    actorUid: 'worker-sec-01',
    isDemo: false,
    nowMs: t0 + 5000,
    testCodeOverride: '112233',
  });
  const codeB = generateTransactionWorkerCode({
    transactionId: txB.transaction.id,
    workerId: 'worker-sec-01',
    actorUid: 'worker-sec-01',
    isDemo: false,
    nowMs: t0 + 6000,
    testCodeOverride: '445566',
  });
  assert.equal(codeA.ok, true);
  assert.equal(codeB.ok, true);

  // Transaction mismatch: code for Tx A rejected on Tx B
  const crossTx = verifyTransactionWorkerCode({
    transactionId: txB.transaction.id,
    payerId: 'contractor-sec-01',
    payerRole: 'contractor',
    code: '112233',
    isDemo: false,
    nowMs: t0 + 10_000,
  });
  assert.equal(crossTx.ok, false);
  if (!crossTx.ok) {
    assert.equal(crossTx.statusCode, 400);
    assert.equal(crossTx.codeError, 'INVALID_CODE');
    assert.equal(crossTx.remainingAttempts, 4);
  }

  // Wrong payer attempting to verify Tx A rejected (403)
  const wrongPayer = verifyTransactionWorkerCode({
    transactionId: txA.transaction.id,
    payerId: 'contractor-sec-01',
    payerRole: 'contractor',
    code: '112233',
    isDemo: false,
    nowMs: t0 + 12_000,
  });
  assert.equal(wrongPayer.ok, false);
  if (!wrongPayer.ok) assert.equal(wrongPayer.statusCode, 403);

  // Expired code (>10 min) rejected (410 CODE_EXPIRED)
  const expiredRes = verifyTransactionWorkerCode({
    transactionId: txA.transaction.id,
    payerId: 'builder-sec-01',
    payerRole: 'builder',
    code: '112233',
    isDemo: false,
    nowMs: t0 + 11 * 60_000,
  });
  assert.equal(expiredRes.ok, false);
  if (!expiredRes.ok) {
    assert.equal(expiredRes.statusCode, 410);
    assert.equal(expiredRes.codeError, 'CODE_EXPIRED');
  }

  // Regenerate fresh code on Tx A ("059102"), verify it -> CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION, then test reuse rejection
  const freshCodeA = generateTransactionWorkerCode({
    transactionId: txA.transaction.id,
    workerId: 'worker-sec-01',
    actorUid: 'worker-sec-01',
    isDemo: false,
    nowMs: t0 + 12 * 60_000,
    testCodeOverride: '059102',
  });
  assert.equal(freshCodeA.ok, true);

  const verifyA = verifyTransactionWorkerCode({
    transactionId: txA.transaction.id,
    payerId: 'builder-sec-01',
    payerRole: 'builder',
    code: '059102',
    isDemo: false,
    nowMs: t0 + 12 * 60_000 + 5000,
  });
  assert.equal(verifyA.ok, true);
  if (verifyA.ok) {
    assert.equal(verifyA.transaction.status, 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION');
  }

  // Reused code on already code-verified Tx A MUST be rejected (409 CODE_ALREADY_VERIFIED)
  const reuseA = verifyTransactionWorkerCode({
    transactionId: txA.transaction.id,
    payerId: 'builder-sec-01',
    payerRole: 'builder',
    code: '059102',
    isDemo: false,
    nowMs: t0 + 12 * 60_000 + 10_000,
  });
  assert.equal(reuseA.ok, false);
  if (!reuseA.ok) {
    assert.equal(reuseA.statusCode, 409);
    assert.equal(reuseA.codeError, 'CODE_ALREADY_VERIFIED');
  }

  // 5-attempt lockout on Tx B
  for (let i = 0; i < 4; i += 1) {
    const fail = verifyTransactionWorkerCode({
      transactionId: txB.transaction.id,
      payerId: 'contractor-sec-01',
      payerRole: 'contractor',
      code: '999999',
      isDemo: false,
      nowMs: t0 + 20_000 + i * 1000,
    });
    assert.equal(fail.ok, false);
    if (!fail.ok && i === 3) {
      assert.equal(fail.statusCode, 429);
      assert.equal(fail.codeError, 'CODE_LOCKED');
    }
  }

  const afterLock = verifyTransactionWorkerCode({
    transactionId: txB.transaction.id,
    payerId: 'contractor-sec-01',
    payerRole: 'contractor',
    code: '445566',
    isDemo: false,
    nowMs: t0 + 30_000,
  });
  assert.equal(afterLock.ok, false);
  if (!afterLock.ok) {
    assert.equal(afterLock.statusCode, 429);
    assert.equal(afterLock.codeError, 'CODE_LOCKED');
  }

  // Cancel unconfirmed Tx B works for owner and rejects wrong payer
  const wrongCancel = cancelPendingCashPaymentRequest({
    transactionId: txB.transaction.id,
    payerId: 'builder-sec-01',
    isDemo: false,
  });
  assert.equal(wrongCancel.ok, false);
  const okCancel = cancelPendingCashPaymentRequest({
    transactionId: txB.transaction.id,
    payerId: 'contractor-sec-01',
    isDemo: false,
  });
  assert.equal(okCancel.ok, true);
  if (okCancel.ok) assert.equal(okCancel.transaction.status, 'CANCELLED');
});

test('Test K + Live Express HTTP E2E: Demo isolation (zero SMS) & full 4-stage + reversal API for Builder, Contractor & Worker', async () => {
  _resetCashPaymentServiceForTests(':memory:');
  const t0 = Date.parse('2026-12-11T14:00:00.000Z');

  // TEST K: Strict demo vs production isolation
  const demoReq = createPendingCashPaymentRequest({
    payerId: 'presenter-uid-01',
    payerName: 'Presenter Builder',
    payerRole: 'builder',
    workerId: 'presenter-uid-01::skilled',
    workerName: 'Ramesh Kumar (Demo)',
    siteId: 'site-demo-1',
    siteName: 'Demo Horizon Site',
    amountInr: 950,
    isDemo: true,
    nowMs: t0,
  });
  assert.equal(demoReq.ok, true);
  if (!demoReq.ok) return;
  assert.equal(demoReq.transaction.isDemo, true);
  assert.equal(demoReq.transaction.status, 'PENDING_CASH_HANDOVER');

  // Production queries MUST NOT see demo transactions
  assert.equal(listCashPaymentsForPayer('presenter-uid-01', { isDemo: false }).length, 0);
  assert.equal(listCashPaymentsForWorker('presenter-uid-01::skilled', { isDemo: false }).length, 0);
  assert.equal(listAllCashPaymentsForAdmin(undefined, { isDemo: false }).transactions.length, 0);

  // Demo queries DO see demo transactions
  assert.equal(listCashPaymentsForPayer('presenter-uid-01', { isDemo: true }).length, 1);
  assert.equal(listCashPaymentsForWorker('presenter-uid-01::skilled', { isDemo: true }).length, 1);

  // Cross-scope (isDemo: false) operations on demo tx blocked (403 DEMO_ISOLATION_MISMATCH)
  const crossScopeCode = generateTransactionWorkerCode({
    transactionId: demoReq.transaction.id,
    workerId: 'presenter-uid-01::skilled',
    actorUid: 'presenter-uid-01',
    isDemo: false,
    nowMs: t0 + 1000,
  });
  assert.equal(crossScopeCode.ok, false);
  if (!crossScopeCode.ok) assert.equal(crossScopeCode.codeError, 'DEMO_ISOLATION_MISMATCH');

  // Scheduler sends ZERO SMS for demo rows
  let smsCalls = 0;
  await processDueCashPaymentJobs({
    nowMs: t0 + 5 * 3_600_000,
    smsAdapter: async () => {
      smsCalls += 1;
      return { delivered: true, channel: 'twilio_sms' };
    },
  });
  assert.equal(smsCalls, 0);

  // Live Express HTTP E2E for Builder, Contractor & Worker
  const app = express();
  app.use(express.json());
  app.use('/api', apiRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const nowSec = Math.floor(Date.now() / 1000);
  const builderToken = issuePhoneSessionToken({
    sub: 'http-builder-01',
    phone: '+919800000001',
    maskedPhone: '+91******0001',
    displayName: 'Apex Builder',
    authMode: 'twilio_sms_otp',
    iat: nowSec,
    exp: nowSec + 3600,
  });
  const contractorToken = issuePhoneSessionToken({
    sub: 'http-contractor-01',
    phone: '+919800000002',
    maskedPhone: '+91******0002',
    displayName: 'Apex Contractor',
    authMode: 'twilio_sms_otp',
    iat: nowSec,
    exp: nowSec + 3600,
  });
  const workerToken = issuePhoneSessionToken({
    sub: 'http-worker-01',
    phone: '+919800000003',
    maskedPhone: '+91******0003',
    displayName: 'Site Worker Mohan',
    authMode: 'twilio_sms_otp',
    iat: nowSec,
    exp: nowSec + 3600,
  });
  const otherWorkerToken = issuePhoneSessionToken({
    sub: 'http-worker-02',
    phone: '+919800000004',
    maskedPhone: '+91******0004',
    displayName: 'Other Worker',
    authMode: 'twilio_sms_otp',
    iat: nowSec,
    exp: nowSec + 3600,
  });

  try {
    // Unauthenticated requests MUST fail with 401
    for (const url of [
      `${baseUrl}/api/cash-payments/requests`,
      `${baseUrl}/api/cash-payments/tx-none/payer-confirm`,
      `${baseUrl}/api/cash-payments/tx-none/reverse`,
    ]) {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 401);
    }

    // --- Live HTTP Builder Full 4-Stage Lifecycle ---
    const bCreate = await fetch(`${baseUrl}/api/cash-payments/requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${builderToken}`,
      },
      body: JSON.stringify({
        workerId: 'http-worker-01',
        workerName: 'Site Worker Mohan',
        payerRole: 'builder',
        payerName: 'Apex Builder',
        siteId: 'site-http-1',
        siteName: 'Tower A',
        amountInr: 950,
      }),
    });
    assert.equal(bCreate.status, 201);
    const bCreateBody = (await bCreate.json()) as {
      transaction: { id: string; transactionReference: string; status: string };
    };
    assert.equal(bCreateBody.transaction.status, 'PENDING_CASH_HANDOVER');

    // Other worker cannot generate code (403)
    const impostorGen = await fetch(
      `${baseUrl}/api/cash-payments/${bCreateBody.transaction.id}/worker-code`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${otherWorkerToken}`,
        },
        body: JSON.stringify({}),
      },
    );
    assert.equal(impostorGen.status, 403);

    // Real worker generates 6-digit code -> status STILL PENDING_CASH_HANDOVER
    const wGenBuilder = await fetch(
      `${baseUrl}/api/cash-payments/${bCreateBody.transaction.id}/worker-code`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${workerToken}`,
        },
        body: JSON.stringify({}),
      },
    );
    assert.equal(wGenBuilder.status, 201);
    const wGenBuilderBody = (await wGenBuilder.json()) as { code: string };
    assert.match(wGenBuilderBody.code, /^\d{6}$/);

    // Stage 3: Builder verifies code -> CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION (NOT confirmed!)
    const bVerify = await fetch(
      `${baseUrl}/api/cash-payments/${bCreateBody.transaction.id}/verify-code`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${builderToken}`,
        },
        body: JSON.stringify({
          code: wGenBuilderBody.code,
          payerRole: 'builder',
        }),
      },
    );
    assert.equal(bVerify.status, 200);
    const bVerifyBody = (await bVerify.json()) as {
      transaction: { id: string; status: string; payerConfirmedAt: string | null };
    };
    assert.equal(bVerifyBody.transaction.id, bCreateBody.transaction.id);
    assert.equal(bVerifyBody.transaction.status, 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION');
    assert.equal(bVerifyBody.transaction.payerConfirmedAt, null);

    // Contractor cannot confirm Builder's transaction (403)
    const wrongConfirm = await fetch(
      `${baseUrl}/api/cash-payments/${bCreateBody.transaction.id}/payer-confirm`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${contractorToken}`,
        },
        body: JSON.stringify({ payerRole: 'contractor' }),
      },
    );
    assert.equal(wrongConfirm.status, 403);

    // Stage 4: Builder explicitly confirms -> PAYER_CONFIRMED_REVERSIBLE with 2-hour deadline
    const bConfirm = await fetch(
      `${baseUrl}/api/cash-payments/${bCreateBody.transaction.id}/payer-confirm`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${builderToken}`,
        },
        body: JSON.stringify({ payerRole: 'builder', payerName: 'Apex Builder' }),
      },
    );
    assert.equal(bConfirm.status, 200);
    const bConfirmBody = (await bConfirm.json()) as {
      transaction: {
        id: string;
        status: string;
        payerConfirmedAt: string;
        reversalDeadlineAt: string;
        canReverse: boolean;
      };
    };
    assert.equal(bConfirmBody.transaction.id, bCreateBody.transaction.id);
    assert.equal(bConfirmBody.transaction.status, 'PAYER_CONFIRMED_REVERSIBLE');
    assert.equal(bConfirmBody.transaction.canReverse, true);
    assert.equal(
      Date.parse(bConfirmBody.transaction.reversalDeadlineAt) -
        Date.parse(bConfirmBody.transaction.payerConfirmedAt),
      PAYER_REVERSAL_WINDOW_MS,
    );

    // --- Live HTTP Contractor Full 4-Stage Lifecycle + Reversal ---
    const cCreate = await fetch(`${baseUrl}/api/cash-payments/requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${contractorToken}`,
      },
      body: JSON.stringify({
        workerId: 'http-worker-01',
        workerName: 'Site Worker Mohan',
        payerRole: 'contractor',
        payerName: 'Apex Contractor',
        siteId: 'site-http-2',
        siteName: 'Tower B',
        amountInr: 750,
      }),
    });
    assert.equal(cCreate.status, 201);
    const cCreateBody = (await cCreate.json()) as {
      transaction: { id: string; payerRole: string; status: string };
    };
    assert.equal(cCreateBody.transaction.payerRole, 'contractor');
    assert.equal(cCreateBody.transaction.status, 'PENDING_CASH_HANDOVER');

    const wGenContractor = await fetch(
      `${baseUrl}/api/cash-payments/${cCreateBody.transaction.id}/worker-code`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${workerToken}`,
        },
        body: JSON.stringify({}),
      },
    );
    assert.equal(wGenContractor.status, 201);
    const wGenContractorBody = (await wGenContractor.json()) as { code: string };

    const cVerify = await fetch(
      `${baseUrl}/api/cash-payments/${cCreateBody.transaction.id}/verify-code`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${contractorToken}`,
        },
        body: JSON.stringify({
          code: wGenContractorBody.code,
          payerRole: 'contractor',
        }),
      },
    );
    assert.equal(cVerify.status, 200);
    const cVerifyBody = (await cVerify.json()) as { transaction: { status: string } };
    assert.equal(cVerifyBody.transaction.status, 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION');

    const cConfirm = await fetch(
      `${baseUrl}/api/cash-payments/${cCreateBody.transaction.id}/payer-confirm`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${contractorToken}`,
        },
        body: JSON.stringify({ payerRole: 'contractor', payerName: 'Apex Contractor' }),
      },
    );
    assert.equal(cConfirm.status, 200);
    const cConfirmBody = (await cConfirm.json()) as { transaction: { status: string } };
    assert.equal(cConfirmBody.transaction.status, 'PAYER_CONFIRMED_REVERSIBLE');

    // Contractor reverses within 2-hour window
    const cReverse = await fetch(
      `${baseUrl}/api/cash-payments/${cCreateBody.transaction.id}/reverse`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${contractorToken}`,
        },
        body: JSON.stringify({
          payerRole: 'contractor',
          payerName: 'Apex Contractor',
          reason: 'Re-verifying site muster count.',
        }),
      },
    );
    assert.equal(cReverse.status, 200);
    const cReverseBody = (await cReverse.json()) as {
      transaction: { id: string; status: string; reversalReason: string };
    };
    assert.equal(cReverseBody.transaction.id, cCreateBody.transaction.id);
    assert.equal(cReverseBody.transaction.status, 'REVERSED');
    assert.equal(cReverseBody.transaction.reversalReason, 'Re-verifying site muster count.');

    // Worker portal lists BOTH canonical transactions with synchronized statuses
    const wListRes = await fetch(`${baseUrl}/api/cash-payments/worker`, {
      headers: { Authorization: `Bearer ${workerToken}` },
    });
    assert.equal(wListRes.status, 200);
    const wListBody = (await wListRes.json()) as {
      transactions: Array<{ id: string; status: string; payerRole: string }>;
    };
    assert.equal(wListBody.transactions.length, 2);
    const wBuilderTx = wListBody.transactions.find((t) => t.id === bCreateBody.transaction.id);
    const wContractorTx = wListBody.transactions.find((t) => t.id === cCreateBody.transaction.id);
    assert.ok(wBuilderTx);
    assert.ok(wContractorTx);
    assert.equal(wBuilderTx.status, 'PAYER_CONFIRMED_REVERSIBLE');
    assert.equal(wContractorTx.status, 'REVERSED');
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve())),
    );
  }
});
