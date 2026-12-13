import crypto from 'node:crypto';
import { envConfig } from '../config/env.ts';
import { getCashPaymentDb, openCashPaymentDb } from './cashPaymentDb.ts';
import {
  maskPhoneNumber,
  normalizePhoneE164,
  sendCashConfirmationSms,
  type CashSmsDeliveryAdapter,
} from './smsService.ts';

export type CashPaymentPayerRole = 'builder' | 'contractor';
export type CashOtpStatus = 'ACTIVE' | 'CONSUMED' | 'EXPIRED' | 'SUPERSEDED' | 'LOCKED';
export type CashPaymentStatus =
  | 'PENDING_CASH_HANDOVER'
  | 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION'
  | 'PAYER_CONFIRMED_REVERSIBLE'
  | 'REVERSED'
  | 'LOCKED'
  | 'EXPIRED'
  | 'CANCELLED'
  // Legacy Stage-2 SMS confirmation statuses preserved for backwards compatibility
  | 'AWAITING_WORKER_CONFIRMATION'
  | 'CONFIRMED'
  | 'DISPUTED'
  | 'NO_RESPONSE';
export type CashNotificationStatus =
  | 'SCHEDULED'
  | 'SENDING'
  | 'SENT'
  | 'RETRY_PENDING'
  | 'FAILED';
export type CashDisputeStatus = 'OPEN' | 'UNDER_INVESTIGATION' | 'RESOLVED';

export interface WorkerCashOtpResult {
  ok: true;
  otpId: string;
  workerId: string;
  workerName: string;
  transactionId?: string | null;
  transactionReference?: string | null;
  isDemo?: boolean;
  code: string;
  status: 'ACTIVE';
  createdAt: string;
  expiresAt: string;
  ttlSeconds: number;
}

export interface CashPaymentTransactionDTO {
  id: string;
  transactionReference: string;
  builderId: string;
  builderName: string;
  payerId: string;
  payerName: string;
  payerRole: CashPaymentPayerRole;
  isDemo: boolean;
  workerId: string;
  workerName: string;
  maskedWorkerPhone: string;
  siteId: string;
  siteName: string;
  amountInr: number;
  paymentMethod: 'CASH';
  status: CashPaymentStatus;
  hasActiveCode: boolean;
  activeCodeExpiresAt: string | null;
  codeVerifiedAt: string | null;
  payerConfirmedAt: string | null;
  reversalDeadlineAt: string | null;
  reversedAt: string | null;
  reversalReason: string | null;
  lockedAt: string | null;
  serverTime: string;
  reversalRemainingSeconds: number;
  canReverse: boolean;
  initiatedAt: string;
  scheduledConfirmationAt: string;
  responseDeadlineAt: string;
  workerConfirmedAt: string | null;
  workerResponse: 'RECEIVED' | 'NOT_RECEIVED' | null;
  disputeReason: string | null;
  disputeId: string | null;
  disputeStatus: CashDisputeStatus | null;
  createdAt: string;
  updatedAt: string;
  notification: {
    id: string;
    notificationType: string;
    scheduledAt: string;
    sentAt: string | null;
    deliveryStatus: CashNotificationStatus;
    twilioMessageSid: string | null;
    retryCount: number;
    maxRetries: number;
    nextRetryAt: string | null;
    lastError: string | null;
  } | null;
  welfareCheck: CashWelfareCheckStateDTO;
}

export type CashWelfareCheckStatus = 'PENDING' | 'NOTIFICATION_READY' | 'FLAG_RAISED';
export type CashWelfareAgnesReviewStatus = 'PENDING' | 'COMPLETED' | 'UNAVAILABLE';

export interface CashWelfareCheckStateDTO {
  welfareCheckEnabled: boolean;
  welfareCheckStartedAt: string;
  welfareCheckDueAt: string;
  welfareCheckStatus: CashWelfareCheckStatus;
  notificationDisplayedAt: string | null;
  demoSimulated: boolean;
  demoSimulatedAt: string | null;
  isTwoHoursElapsed: boolean;
  isNotificationReady: boolean;
  remainingSeconds: number;
  flagRaised: boolean;
  flagRaisedAt: string | null;
  flagStatus: 'PAYMENT_CONCERN_RAISED' | null;
  flagId: string | null;
  flagSource: 'TWO_HOUR_WELFARE_CHECK' | null;
  agnesReviewStatus: CashWelfareAgnesReviewStatus | null;
  agnesSummary: string | null;
  agnesRecommendation: string | null;
  requiresHumanReview: boolean;
}

export interface CashPaymentAuditLogDTO {
  id: string;
  transactionId: string | null;
  workerId: string | null;
  builderId: string | null;
  actorUid: string;
  actorRole: string;
  eventType: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export const WORKER_CASH_OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const WORKER_CASH_OTP_MAX_ATTEMPTS = 5;
export const PAYER_REVERSAL_WINDOW_MS = 2 * 60 * 60 * 1000; // Exact 2-hour decision/reversal window
export const WELFARE_CHECK_DELAY_MS = 2 * 60 * 60 * 1000; // Separate exact 2-hour payer welfare-check delay
const CASH_OTP_RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const CASH_OTP_MAX_VERIFY_ATTEMPTS_PER_WINDOW = 10;
const SMS_RETRY_BASE_MS = 5 * 60 * 1000; // 5 minutes exponential backoff

const verifyRateBuckets = new Map<string, number[]>();

function hashCashOtp(code: string, salt: string): string {
  return crypto.scryptSync(code, salt, 32).toString('hex');
}

/**
 * Cryptographically generates a 6-digit confirmation code string (000000-999999),
 * always preserving leading zeros.
 */
function generateSecureSixDigitCode(testCodeOverride?: string): string {
  if (
    envConfig.nodeEnv !== 'production' &&
    typeof testCodeOverride === 'string' &&
    /^\d{6}$/.test(testCodeOverride)
  ) {
    return testCodeOverride;
  }
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function makeTransactionReference(nowMs: number): string {
  const datePart = new Date(nowMs).toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `BB-CASH-${datePart}-${randPart}`;
}

function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  nowMs: number,
): { allowed: boolean; retryAfterSeconds: number } {
  const existing = (verifyRateBuckets.get(key) || []).filter((ts) => nowMs - ts < windowMs);
  if (existing.length >= maxRequests) {
    const oldest = existing[0] || nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    verifyRateBuckets.set(key, existing);
    return { allowed: false, retryAfterSeconds };
  }
  existing.push(nowMs);
  verifyRateBuckets.set(key, existing);
  return { allowed: true, retryAfterSeconds: 0 };
}

function appendAuditLog(params: {
  transactionId?: string | null;
  workerId?: string | null;
  builderId?: string | null;
  actorUid: string;
  actorRole: string;
  eventType: string;
  details: Record<string, unknown>;
  nowIso: string;
}): void {
  const db = getCashPaymentDb();
  // Defensive sanitization: never write raw OTP codes or secrets to audit logs
  const safeDetails = { ...params.details };
  delete safeDetails.otpCode;
  delete safeDetails.code;
  delete safeDetails.hashedOtp;

  db.prepare(
    `INSERT INTO cash_payment_audit_logs
      (id, transaction_id, worker_id, builder_id, actor_uid, actor_role, event_type, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    makeId('caud'),
    params.transactionId ?? null,
    params.workerId ?? null,
    params.builderId ?? null,
    params.actorUid,
    params.actorRole,
    params.eventType,
    JSON.stringify(safeDetails),
    params.nowIso,
  );
}

interface JoinedTransactionRow {
  id: string;
  transaction_reference: string;
  builder_id: string;
  builder_name: string;
  payer_role: CashPaymentPayerRole;
  is_demo: number;
  worker_id: string;
  worker_name: string;
  worker_phone_e164: string;
  site_id: string;
  site_name: string;
  amount_inr: number;
  payment_method: 'CASH';
  status: CashPaymentStatus;
  code_verified_at: string | null;
  payer_confirmed_at: string | null;
  reversal_deadline_at: string | null;
  reversed_at: string | null;
  reversal_reason: string | null;
  locked_at: string | null;
  initiated_at: string;
  scheduled_confirmation_at: string;
  response_deadline_at: string;
  worker_confirmed_at: string | null;
  worker_response: 'RECEIVED' | 'NOT_RECEIVED' | null;
  dispute_reason: string | null;
  dispute_id: string | null;
  dispute_status: CashDisputeStatus | null;
  created_at: string;
  updated_at: string;
  active_code_expires_at: string | null;
  notif_id: string | null;
  notif_type: string | null;
  notif_scheduled_at: string | null;
  notif_sent_at: string | null;
  notif_delivery_status: CashNotificationStatus | null;
  notif_twilio_sid: string | null;
  notif_retry_count: number | null;
  notif_max_retries: number | null;
  notif_next_retry_at: string | null;
  notif_last_error: string | null;
  welfare_check_enabled: number | null;
  welfare_check_started_at: string | null;
  welfare_check_due_at: string | null;
  welfare_check_status: CashWelfareCheckStatus | null;
  welfare_notification_displayed_at: string | null;
  welfare_demo_simulated: number | null;
  welfare_demo_simulated_at: string | null;
  welfare_flag_raised: number | null;
  welfare_flag_raised_at: string | null;
  welfare_flag_status: 'PAYMENT_CONCERN_RAISED' | null;
  welfare_flag_id: string | null;
  welfare_flag_source: 'TWO_HOUR_WELFARE_CHECK' | null;
  welfare_flag_agnes_review_status: CashWelfareAgnesReviewStatus | null;
  welfare_flag_agnes_summary: string | null;
  welfare_flag_agnes_recommendation: string | null;
  welfare_flag_requires_human_review: number | null;
}

const SELECT_JOINED_TX_SQL = `
  SELECT
    t.id,
    t.transaction_reference,
    t.builder_id,
    t.builder_name,
    t.payer_role,
    t.is_demo,
    t.worker_id,
    t.worker_name,
    t.worker_phone_e164,
    t.site_id,
    t.site_name,
    t.amount_inr,
    t.payment_method,
    t.status,
    t.code_verified_at,
    t.payer_confirmed_at,
    t.reversal_deadline_at,
    t.reversed_at,
    t.reversal_reason,
    t.locked_at,
    t.initiated_at,
    t.scheduled_confirmation_at,
    t.response_deadline_at,
    t.worker_confirmed_at,
    t.worker_response,
    t.dispute_reason,
    t.dispute_id,
    d.status AS dispute_status,
    t.created_at,
    t.updated_at,
    (
      SELECT o.expires_at
      FROM worker_cash_otps o
      WHERE o.transaction_id = t.id AND o.status = 'ACTIVE'
      ORDER BY o.created_at DESC
      LIMIT 1
    ) AS active_code_expires_at,
    n.id AS notif_id,
    n.notification_type AS notif_type,
    n.scheduled_at AS notif_scheduled_at,
    n.sent_at AS notif_sent_at,
    n.delivery_status AS notif_delivery_status,
    n.twilio_message_sid AS notif_twilio_sid,
    n.retry_count AS notif_retry_count,
    n.max_retries AS notif_max_retries,
    n.next_retry_at AS notif_next_retry_at,
    n.last_error AS notif_last_error,
    t.welfare_check_enabled,
    t.welfare_check_started_at,
    t.welfare_check_due_at,
    t.welfare_check_status,
    t.welfare_notification_displayed_at,
    t.welfare_demo_simulated,
    t.welfare_demo_simulated_at,
    t.welfare_flag_raised,
    t.welfare_flag_raised_at,
    t.welfare_flag_status,
    t.welfare_flag_id,
    t.welfare_flag_source,
    t.welfare_flag_agnes_review_status,
    t.welfare_flag_agnes_summary,
    t.welfare_flag_agnes_recommendation,
    t.welfare_flag_requires_human_review
  FROM cash_payment_transactions t
  LEFT JOIN cash_payment_notifications n ON n.transaction_id = t.id
  LEFT JOIN cash_payment_disputes d ON d.transaction_id = t.id
`;

function mapJoinedRow(row: JoinedTransactionRow, nowMs: number = Date.now()): CashPaymentTransactionDTO {
  const payerRole: CashPaymentPayerRole = row.payer_role === 'contractor' ? 'contractor' : 'builder';
  const activeExp = row.active_code_expires_at || null;
  const hasActiveCode = Boolean(activeExp && Date.parse(activeExp) > nowMs);
  const reversalDeadlineAt = row.reversal_deadline_at || null;
  const reversalRemainingSeconds =
    row.status === 'PAYER_CONFIRMED_REVERSIBLE' && reversalDeadlineAt
      ? Math.max(0, Math.floor((Date.parse(reversalDeadlineAt) - nowMs) / 1000))
      : 0;
  const canReverse =
    row.status === 'PAYER_CONFIRMED_REVERSIBLE' && reversalRemainingSeconds > 0;

  // Separate two-hour payer welfare-check timing (strictly independent of payment status)
  const welfareStartedAt = row.welfare_check_started_at || row.initiated_at || row.created_at;
  const parsedStartedMs = Date.parse(welfareStartedAt);
  const welfareDueAt =
    row.welfare_check_due_at ||
    new Date((Number.isNaN(parsedStartedMs) ? nowMs : parsedStartedMs) + WELFARE_CHECK_DELAY_MS).toISOString();
  const parsedDueMs = Date.parse(welfareDueAt);
  const welfareRemainingSeconds = Number.isNaN(parsedDueMs)
    ? 0
    : Math.max(0, Math.floor((parsedDueMs - nowMs) / 1000));
  const isTwoHoursElapsed = !Number.isNaN(parsedDueMs) && nowMs >= parsedDueMs;
  const demoSimulated = Boolean(row.welfare_demo_simulated);
  const flagRaised = Boolean(row.welfare_flag_raised);
  const isNotificationReady = flagRaised || demoSimulated || isTwoHoursElapsed;
  const computedWelfareStatus: CashWelfareCheckStatus = flagRaised
    ? 'FLAG_RAISED'
    : isNotificationReady
      ? 'NOTIFICATION_READY'
      : 'PENDING';

  return {
    id: row.id,
    transactionReference: row.transaction_reference,
    builderId: row.builder_id,
    builderName: row.builder_name,
    payerId: row.builder_id,
    payerName: row.builder_name,
    payerRole,
    isDemo: Boolean(row.is_demo),
    workerId: row.worker_id,
    workerName: row.worker_name,
    maskedWorkerPhone: row.worker_phone_e164 ? maskPhoneNumber(row.worker_phone_e164) : '',
    siteId: row.site_id,
    siteName: row.site_name,
    amountInr: Number(row.amount_inr),
    paymentMethod: 'CASH',
    status: row.status,
    hasActiveCode,
    activeCodeExpiresAt: hasActiveCode ? activeExp : null,
    codeVerifiedAt: row.code_verified_at || null,
    payerConfirmedAt: row.payer_confirmed_at || null,
    reversalDeadlineAt,
    reversedAt: row.reversed_at || null,
    reversalReason: row.reversal_reason || null,
    lockedAt: row.locked_at || null,
    serverTime: new Date(nowMs).toISOString(),
    reversalRemainingSeconds,
    canReverse,
    initiatedAt: row.initiated_at,
    scheduledConfirmationAt: row.scheduled_confirmation_at,
    responseDeadlineAt: row.response_deadline_at,
    workerConfirmedAt: row.worker_confirmed_at,
    workerResponse: row.worker_response,
    disputeReason: row.dispute_reason,
    disputeId: row.dispute_id,
    disputeStatus: row.dispute_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    notification: row.notif_id
      ? {
          id: row.notif_id,
          notificationType: row.notif_type || 'CASH_PAYMENT_CONFIRMATION_SMS',
          scheduledAt: row.notif_scheduled_at || row.scheduled_confirmation_at,
          sentAt: row.notif_sent_at,
          deliveryStatus: row.notif_delivery_status || 'SCHEDULED',
          twilioMessageSid: row.notif_twilio_sid,
          retryCount: Number(row.notif_retry_count ?? 0),
          maxRetries: Number(row.notif_max_retries ?? 3),
          nextRetryAt: row.notif_next_retry_at,
          lastError: row.notif_last_error,
        }
      : null,
    welfareCheck: {
      welfareCheckEnabled: row.welfare_check_enabled === null ? true : Boolean(row.welfare_check_enabled),
      welfareCheckStartedAt: welfareStartedAt,
      welfareCheckDueAt: welfareDueAt,
      welfareCheckStatus: computedWelfareStatus,
      notificationDisplayedAt: row.welfare_notification_displayed_at || null,
      demoSimulated,
      demoSimulatedAt: row.welfare_demo_simulated_at || null,
      isTwoHoursElapsed,
      isNotificationReady,
      remainingSeconds: isNotificationReady ? 0 : welfareRemainingSeconds,
      flagRaised,
      flagRaisedAt: row.welfare_flag_raised_at || null,
      flagStatus: flagRaised ? row.welfare_flag_status || 'PAYMENT_CONCERN_RAISED' : null,
      flagId: row.welfare_flag_id || null,
      flagSource: flagRaised ? row.welfare_flag_source || 'TWO_HOUR_WELFARE_CHECK' : null,
      agnesReviewStatus: row.welfare_flag_agnes_review_status || null,
      agnesSummary: row.welfare_flag_agnes_summary || null,
      agnesRecommendation: row.welfare_flag_agnes_recommendation || null,
      requiresHumanReview: Boolean(row.welfare_flag_requires_human_review),
    },
  };
}

/**
 * Internal helper that atomically locks any PAYER_CONFIRMED_REVERSIBLE transaction whose
 * server-side two-hour reversal_deadline_at has elapsed. Assumes caller already holds a
 * SQLite transaction (BEGIN IMMEDIATE).
 */
function autoLockExpiredInOpenTransaction(nowMs: number): number {
  const db = getCashPaymentDb();
  const nowIso = new Date(nowMs).toISOString();
  const dueToLock = db
    .prepare(
      `SELECT id, transaction_reference, builder_id, payer_role, worker_id, amount_inr, reversal_deadline_at, is_demo
       FROM cash_payment_transactions
       WHERE status = 'PAYER_CONFIRMED_REVERSIBLE'
         AND reversal_deadline_at IS NOT NULL
         AND reversal_deadline_at <= ?
       LIMIT 100`,
    )
    .all(nowIso) as Array<{
    id: string;
    transaction_reference: string;
    builder_id: string;
    payer_role: CashPaymentPayerRole;
    worker_id: string;
    amount_inr: number;
    reversal_deadline_at: string;
    is_demo: number;
  }>;

  let lockedCount = 0;
  for (const tx of dueToLock) {
    const upd = db
      .prepare(
        `UPDATE cash_payment_transactions
         SET status = 'LOCKED',
             locked_at = ?,
             updated_at = ?
         WHERE id = ? AND status = 'PAYER_CONFIRMED_REVERSIBLE'`,
      )
      .run(nowIso, nowIso, tx.id);

    if (upd.changes === 1) {
      lockedCount += 1;
      appendAuditLog({
        transactionId: tx.id,
        workerId: tx.worker_id,
        builderId: tx.builder_id,
        actorUid: 'system_lock_enforcer',
        actorRole: 'system',
        eventType: 'AUTO_LOCKED_AFTER_REVERSAL_WINDOW',
        details: {
          transactionReference: tx.transaction_reference,
          payerRole: tx.payer_role,
          amountInr: tx.amount_inr,
          reversalDeadlineAt: tx.reversal_deadline_at,
          lockedAt: nowIso,
          isDemo: Boolean(tx.is_demo),
        },
        nowIso,
      });
    }
  }
  return lockedCount;
}

/**
 * Server-authoritative automatic lock sweep: permanently transitions all
 * PAYER_CONFIRMED_REVERSIBLE transactions past their 2-hour reversal deadline to LOCKED.
 */
export function autoLockExpiredPayerConfirmations(nowMs: number = Date.now()): number {
  const db = getCashPaymentDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const lockedCount = autoLockExpiredInOpenTransaction(nowMs);
    db.exec('COMMIT');
    return lockedCount;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * PART 2 (Worker-side): Securely generates a single-use 6-digit cash payment verification OTP
 * bound exclusively to the authenticated worker. Never logged or exposed to builder APIs.
 */
export function generateWorkerCashOtp(params: {
  workerId: string;
  workerName: string;
  actorUid: string;
  isDemo?: boolean;
  ttlMs?: number;
  nowMs?: number;
  testCodeOverride?: string;
}): WorkerCashOtpResult {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMs =
    typeof params.ttlMs === 'number' && params.ttlMs > 0 ? params.ttlMs : WORKER_CASH_OTP_TTL_MS;
  const expiresIso = new Date(nowMs + ttlMs).toISOString();
  const isDemoInt = params.isDemo ? 1 : 0;

  const code = generateSecureSixDigitCode(params.testCodeOverride);
  const salt = crypto.randomBytes(16).toString('hex');
  const hashedOtp = hashCashOtp(code, salt);
  const otpId = makeId('cotp');

  db.exec('BEGIN IMMEDIATE');
  try {
    // Supersede any previous standalone active cash OTPs belonging exclusively to this worker
    db.prepare(
      `UPDATE worker_cash_otps
       SET status = 'SUPERSEDED'
       WHERE worker_id = ? AND transaction_id IS NULL AND is_demo = ? AND status = 'ACTIVE'`,
    ).run(params.workerId, isDemoInt);

    db.prepare(
      `INSERT INTO worker_cash_otps
        (id, worker_id, worker_name, transaction_id, is_demo, hashed_otp, salt, status, attempt_count, created_at, expires_at, consumed_at)
       VALUES (?, ?, ?, NULL, ?, ?, ?, 'ACTIVE', 0, ?, ?, NULL)`,
    ).run(
      otpId,
      params.workerId,
      params.workerName.slice(0, 100),
      isDemoInt,
      hashedOtp,
      salt,
      nowIso,
      expiresIso,
    );

    appendAuditLog({
      workerId: params.workerId,
      actorUid: params.actorUid,
      actorRole: 'worker',
      eventType: 'OTP_GENERATED',
      details: {
        otpId,
        isDemo: Boolean(params.isDemo),
        expiresAt: expiresIso,
        ttlSeconds: Math.round(ttlMs / 1000),
      },
      nowIso,
    });

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    ok: true,
    otpId,
    workerId: params.workerId,
    workerName: params.workerName.slice(0, 100),
    transactionId: null,
    isDemo: Boolean(params.isDemo),
    code,
    status: 'ACTIVE',
    createdAt: nowIso,
    expiresAt: expiresIso,
    ttlSeconds: Math.round(ttlMs / 1000),
  };
}

// ---------------------------------------------------------------------------
// UNIFIED REQUEST-FIRST WORKER-GENERATED 6-DIGIT CODE FLOW (BUILDER + CONTRACTOR)
// ---------------------------------------------------------------------------

export interface CreatePendingCashRequestParams {
  payerId: string;
  payerName: string;
  payerRole: CashPaymentPayerRole;
  workerId: string;
  workerName: string;
  workerPhoneRaw?: string;
  siteId: string;
  siteName: string;
  amountInr: number;
  idempotencyKey?: string;
  isDemo?: boolean;
  nowMs?: number;
}

/**
 * STEP A (Payer — Builder OR Contractor): Creates a pending cash-payment request
 * awaiting the worker's in-person 6-digit confirmation code. Requires NO SMS delivery.
 */
export function createPendingCashPaymentRequest(params: CreatePendingCashRequestParams):
  | {
      ok: true;
      idempotentReplay: boolean;
      message: string;
      transaction: CashPaymentTransactionDTO;
    }
  | {
      ok: false;
      statusCode: number;
      codeError: string;
      error: string;
    } {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const payerRole: CashPaymentPayerRole =
    params.payerRole === 'contractor' ? 'contractor' : 'builder';
  const isDemoInt = params.isDemo ? 1 : 0;

  if (
    !params.payerId.trim() ||
    !params.workerId.trim() ||
    !params.siteId.trim() ||
    !params.siteName.trim()
  ) {
    return {
      ok: false,
      statusCode: 400,
      codeError: 'INVALID_PAYMENT_DETAILS',
      error: 'Valid payer, worker, and construction site details are required.',
    };
  }

  if (!Number.isFinite(params.amountInr) || params.amountInr < 1 || params.amountInr > 500_000) {
    return {
      ok: false,
      statusCode: 400,
      codeError: 'INVALID_AMOUNT',
      error: 'Enter a valid cash payment amount between ₹1 and ₹5,00,000.',
    };
  }

  const normalizedPhone = params.workerPhoneRaw?.trim()
    ? normalizePhoneE164(params.workerPhoneRaw.trim()) || ''
    : '';
  const cleanIdempotencyKey =
    typeof params.idempotencyKey === 'string' && params.idempotencyKey.trim().length >= 4
      ? params.idempotencyKey.trim().slice(0, 128)
      : null;

  db.exec('BEGIN IMMEDIATE');
  try {
    if (cleanIdempotencyKey) {
      const existingRow = db
        .prepare(
          `${SELECT_JOINED_TX_SQL}
           WHERE t.builder_id = ? AND t.idempotency_key = ?
           LIMIT 1`,
        )
        .get(params.payerId, cleanIdempotencyKey) as JoinedTransactionRow | undefined;

      if (existingRow) {
        db.exec('COMMIT');
        return {
          ok: true,
          idempotentReplay: true,
          message:
            'Pending cash payment request ready. Ask the worker to open their portal and share their 6-digit confirmation code.',
          transaction: mapJoinedRow(existingRow, nowMs),
        };
      }
    }

    const txId = makeId('ctx');
    const txRef = makeTransactionReference(nowMs);
    const roundedAmount = Math.round(params.amountInr * 100) / 100;
    const deadlineIso = new Date(nowMs + 24 * 3_600_000).toISOString();
    const welfareDueIso = new Date(nowMs + WELFARE_CHECK_DELAY_MS).toISOString();

    db.prepare(
      `INSERT INTO cash_payment_transactions (
        id, transaction_reference, idempotency_key,
        builder_id, builder_name, payer_role, is_demo,
        worker_id, worker_name, worker_phone_e164,
        site_id, site_name, amount_inr, payment_method, status, otp_id,
        initiated_at, scheduled_confirmation_at, response_deadline_at,
        welfare_check_enabled, welfare_check_started_at, welfare_check_due_at, welfare_check_status,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CASH', 'PENDING_CASH_HANDOVER', NULL, ?, ?, ?, 1, ?, ?, 'PENDING', ?, ?)`,
    ).run(
      txId,
      txRef,
      cleanIdempotencyKey,
      params.payerId,
      params.payerName.trim().slice(0, 100) || (payerRole === 'contractor' ? 'Site Contractor' : 'Site Builder'),
      payerRole,
      isDemoInt,
      params.workerId.trim().slice(0, 160),
      params.workerName.trim().slice(0, 100) || 'Site Worker',
      normalizedPhone,
      params.siteId.trim().slice(0, 128),
      params.siteName.trim().slice(0, 140),
      roundedAmount,
      nowIso,
      nowIso,
      deadlineIso,
      nowIso,
      welfareDueIso,
      nowIso,
      nowIso,
    );

    appendAuditLog({
      transactionId: txId,
      workerId: params.workerId,
      builderId: params.payerId,
      actorUid: params.payerId,
      actorRole: payerRole,
      eventType: 'CASH_REQUEST_CREATED',
      details: {
        transactionReference: txRef,
        payerRole,
        isDemo: Boolean(params.isDemo),
        siteId: params.siteId,
        siteName: params.siteName,
        amountInr: roundedAmount,
        status: 'PENDING_CASH_HANDOVER',
      },
      nowIso,
    });

    const createdRow = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(txId) as unknown as JoinedTransactionRow;

    db.exec('COMMIT');
    return {
      ok: true,
      idempotentReplay: false,
      message:
        'Pending cash handover created. Ask the worker to generate their 6-digit cash handover code in their portal.',
      transaction: mapJoinedRow(createdRow, nowMs),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * STEP B (Worker Portal): Securely generates a single-use, 10-minute 6-digit string code
 * bound strictly to ONE pending cash-payment transaction and its assigned worker.
 * Preserves leading zeros (e.g. "004219") and never exposes codes across workers or transactions.
 */
export function generateTransactionWorkerCode(params: {
  transactionId: string;
  workerId: string;
  actorUid: string;
  allowedWorkerIds?: string[];
  isDemo?: boolean;
  ttlMs?: number;
  nowMs?: number;
  testCodeOverride?: string;
}):
  | WorkerCashOtpResult
  | {
      ok: false;
      statusCode: number;
      codeError: string;
      error: string;
    } {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const ttlMs =
    typeof params.ttlMs === 'number' && params.ttlMs > 0 ? params.ttlMs : WORKER_CASH_OTP_TTL_MS;
  const expiresIso = new Date(nowMs + ttlMs).toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const tx = db
      .prepare(
        `SELECT id, transaction_reference, builder_id, payer_role, is_demo, worker_id, worker_name, status
         FROM cash_payment_transactions
         WHERE id = ?`,
      )
      .get(params.transactionId) as
      | {
          id: string;
          transaction_reference: string;
          builder_id: string;
          payer_role: CashPaymentPayerRole;
          is_demo: number;
          worker_id: string;
          worker_name: string;
          status: CashPaymentStatus;
        }
      | undefined;

    if (!tx) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 404,
        codeError: 'TRANSACTION_NOT_FOUND',
        error: 'Cash payment request was not found.',
      };
    }

    const authorizedSet = new Set<string>([
      params.workerId,
      ...(params.allowedWorkerIds || []),
    ]);
    if (!authorizedSet.has(tx.worker_id)) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'ACCESS_DENIED',
        error: 'Only the assigned worker may generate a confirmation code for this cash payment.',
      };
    }

    if (typeof params.isDemo === 'boolean' && Boolean(tx.is_demo) !== params.isDemo) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'DEMO_ISOLATION_MISMATCH',
        error: 'Demo and production cash payment requests are isolated and cannot be mixed.',
      };
    }

    if (tx.status !== 'PENDING_CASH_HANDOVER') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'TRANSACTION_NOT_PENDING_HANDOVER',
        error: `Cannot generate a cash handover code because this transaction is already ${tx.status}.`,
      };
    }

    // Supersede any previous active code for THIS exact transaction only
    db.prepare(
      `UPDATE worker_cash_otps
       SET status = 'SUPERSEDED'
       WHERE transaction_id = ? AND status = 'ACTIVE'`,
    ).run(tx.id);

    const code = generateSecureSixDigitCode(params.testCodeOverride);
    const salt = crypto.randomBytes(16).toString('hex');
    const hashedOtp = hashCashOtp(code, salt);
    const otpId = makeId('cotp');

    db.prepare(
      `INSERT INTO worker_cash_otps
        (id, worker_id, worker_name, transaction_id, is_demo, hashed_otp, salt, status, attempt_count, created_at, expires_at, consumed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', 0, ?, ?, NULL)`,
    ).run(
      otpId,
      tx.worker_id,
      tx.worker_name.slice(0, 100),
      tx.id,
      tx.is_demo,
      hashedOtp,
      salt,
      nowIso,
      expiresIso,
    );

    // IMPORTANT: Generating the 6-digit code NEVER marks the payment as confirmed.
    // Status remains PENDING_CASH_HANDOVER until the payer verifies the code and then explicitly confirms.
    db.prepare(
      `UPDATE cash_payment_transactions
       SET status = 'PENDING_CASH_HANDOVER', updated_at = ?
       WHERE id = ?`,
    ).run(nowIso, tx.id);

    appendAuditLog({
      transactionId: tx.id,
      workerId: tx.worker_id,
      builderId: tx.builder_id,
      actorUid: params.actorUid,
      actorRole: 'worker',
      eventType: 'WORKER_CODE_GENERATED',
      details: {
        otpId,
        transactionReference: tx.transaction_reference,
        isDemo: Boolean(tx.is_demo),
        expiresAt: expiresIso,
        ttlSeconds: Math.round(ttlMs / 1000),
      },
      nowIso,
    });

    db.exec('COMMIT');
    return {
      ok: true,
      otpId,
      transactionId: tx.id,
      transactionReference: tx.transaction_reference,
      workerId: tx.worker_id,
      workerName: tx.worker_name,
      isDemo: Boolean(tx.is_demo),
      code,
      status: 'ACTIVE',
      createdAt: nowIso,
      expiresAt: expiresIso,
      ttlSeconds: Math.round(ttlMs / 1000),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * STEP C (Payer — Builder OR Contractor): Atomically verifies the worker-generated
 * 6-digit string code against THIS exact transaction, worker, payer, expiry, single-use
 * status, and attempt limit — then confirms the shared transaction record.
 */
export function verifyTransactionWorkerCode(params: {
  transactionId: string;
  payerId: string;
  payerRole?: CashPaymentPayerRole;
  code: string;
  expectedWorkerId?: string;
  isDemo?: boolean;
  nowMs?: number;
}):
  | {
      ok: true;
      message: string;
      transaction: CashPaymentTransactionDTO;
    }
  | {
      ok: false;
      statusCode: number;
      codeError: string;
      remainingAttempts?: number;
      retryAfterSeconds?: number;
      error: string;
    } {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // Preserve leading zeros by strictly validating as a 6-character digit string
  const cleanCode = typeof params.code === 'string' ? params.code.trim() : '';
  if (!/^\d{6}$/.test(cleanCode)) {
    return {
      ok: false,
      statusCode: 400,
      codeError: 'INVALID_CODE_FORMAT',
      error: 'Enter the exact 6-digit confirmation code shown on the worker portal.',
    };
  }

  const rate = checkRateLimit(
    `txverify:${params.payerId}:${params.transactionId}`,
    CASH_OTP_MAX_VERIFY_ATTEMPTS_PER_WINDOW,
    CASH_OTP_RATE_WINDOW_MS,
    nowMs,
  );
  if (!rate.allowed) {
    return {
      ok: false,
      statusCode: 429,
      codeError: 'RATE_LIMITED',
      retryAfterSeconds: rate.retryAfterSeconds,
      error: `Too many code verification attempts for this payment. Wait ${rate.retryAfterSeconds}s and try again.`,
    };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    const tx = db
      .prepare(
        `SELECT id, transaction_reference, builder_id, payer_role, is_demo, worker_id, worker_name, site_id, amount_inr, status
         FROM cash_payment_transactions
         WHERE id = ?`,
      )
      .get(params.transactionId) as
      | {
          id: string;
          transaction_reference: string;
          builder_id: string;
          payer_role: CashPaymentPayerRole;
          is_demo: number;
          worker_id: string;
          worker_name: string;
          site_id: string;
          amount_inr: number;
          status: CashPaymentStatus;
        }
      | undefined;

    if (!tx) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 404,
        codeError: 'TRANSACTION_NOT_FOUND',
        error: 'Cash payment transaction was not found.',
      };
    }

    if (tx.builder_id !== params.payerId) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'ACCESS_DENIED',
        error: 'Only the Builder or Contractor who initiated this cash payment may confirm it.',
      };
    }

    if (params.expectedWorkerId && tx.worker_id !== params.expectedWorkerId) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'WORKER_MISMATCH',
        error: 'This transaction belongs to a different worker and cannot be confirmed here.',
      };
    }

    if (typeof params.isDemo === 'boolean' && Boolean(tx.is_demo) !== params.isDemo) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'DEMO_ISOLATION_MISMATCH',
        error: 'Demo and production cash transactions are strictly isolated.',
      };
    }

    if (tx.status === 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'CODE_ALREADY_VERIFIED',
        error:
          'The worker handover code is already verified. Click "CONFIRM CASH PAYMENT" to explicitly confirm and start the two-hour decision window.',
      };
    }

    if (tx.status === 'PAYER_CONFIRMED_REVERSIBLE' || tx.status === 'LOCKED' || tx.status === 'CONFIRMED') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'ALREADY_CONFIRMED',
        error: 'This cash payment transaction has already been confirmed.',
      };
    }

    if (tx.status !== 'PENDING_CASH_HANDOVER') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'TRANSACTION_CLOSED',
        error: `This cash payment cannot be verified because its status is ${tx.status}.`,
      };
    }

    const actorRole = params.payerRole || tx.payer_role || 'builder';

    // Strictly look up ONLY the latest code bound to THIS exact (transaction_id, worker_id)
    const otpRow = db
      .prepare(
        `SELECT id, worker_id, transaction_id, hashed_otp, salt, status, attempt_count, expires_at, consumed_at
         FROM worker_cash_otps
         WHERE transaction_id = ? AND worker_id = ?
         ORDER BY created_at DESC
         LIMIT 1`,
      )
      .get(tx.id, tx.worker_id) as
      | {
          id: string;
          worker_id: string;
          transaction_id: string;
          hashed_otp: string;
          salt: string;
          status: CashOtpStatus;
          attempt_count: number;
          expires_at: string;
          consumed_at: string | null;
        }
      | undefined;

    if (!otpRow) {
      appendAuditLog({
        transactionId: tx.id,
        workerId: tx.worker_id,
        builderId: tx.builder_id,
        actorUid: params.payerId,
        actorRole,
        eventType: 'WORKER_CODE_VERIFICATION_FAILED',
        details: { reason: 'CODE_NOT_GENERATED', transactionReference: tx.transaction_reference },
        nowIso,
      });
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: 404,
        codeError: 'CODE_NOT_GENERATED',
        error:
          'The worker has not generated a 6-digit confirmation code for this payment yet. Ask the worker to open their portal and tap "Generate 6-Digit Code".',
      };
    }

    if (otpRow.status === 'CONSUMED') {
      appendAuditLog({
        transactionId: tx.id,
        workerId: tx.worker_id,
        builderId: tx.builder_id,
        actorUid: params.payerId,
        actorRole,
        eventType: 'WORKER_CODE_VERIFICATION_FAILED',
        details: { otpId: otpRow.id, reason: 'CODE_ALREADY_USED' },
        nowIso,
      });
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'CODE_ALREADY_USED',
        error: 'This confirmation code has already been used.',
      };
    }

    if (otpRow.status === 'LOCKED' || otpRow.attempt_count >= WORKER_CASH_OTP_MAX_ATTEMPTS) {
      appendAuditLog({
        transactionId: tx.id,
        workerId: tx.worker_id,
        builderId: tx.builder_id,
        actorUid: params.payerId,
        actorRole,
        eventType: 'WORKER_CODE_VERIFICATION_FAILED',
        details: { otpId: otpRow.id, reason: 'CODE_LOCKED' },
        nowIso,
      });
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: 429,
        codeError: 'CODE_LOCKED',
        error:
          'Too many incorrect code entries. Ask the worker to generate a fresh 6-digit code in their portal.',
      };
    }

    if (otpRow.status === 'EXPIRED' || Date.parse(otpRow.expires_at) <= nowMs) {
      db.prepare(`UPDATE worker_cash_otps SET status = 'EXPIRED' WHERE id = ?`).run(otpRow.id);
      appendAuditLog({
        transactionId: tx.id,
        workerId: tx.worker_id,
        builderId: tx.builder_id,
        actorUid: params.payerId,
        actorRole,
        eventType: 'WORKER_CODE_VERIFICATION_FAILED',
        details: { otpId: otpRow.id, reason: 'CODE_EXPIRED' },
        nowIso,
      });
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: 410,
        codeError: 'CODE_EXPIRED',
        error:
          'This 6-digit confirmation code has expired. Ask the worker to generate a fresh code.',
      };
    }

    if (otpRow.status !== 'ACTIVE') {
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: 410,
        codeError: 'CODE_INACTIVE',
        error: 'This code is no longer active. Ask the worker for their newest 6-digit code.',
      };
    }

    const submittedHash = Buffer.from(hashCashOtp(cleanCode, otpRow.salt), 'hex');
    const expectedHash = Buffer.from(otpRow.hashed_otp, 'hex');
    const isMatch =
      submittedHash.length === expectedHash.length &&
      crypto.timingSafeEqual(submittedHash, expectedHash);

    if (!isMatch) {
      const nextAttempts = otpRow.attempt_count + 1;
      const nextStatus: CashOtpStatus =
        nextAttempts >= WORKER_CASH_OTP_MAX_ATTEMPTS ? 'LOCKED' : 'ACTIVE';
      db.prepare(`UPDATE worker_cash_otps SET attempt_count = ?, status = ? WHERE id = ?`).run(
        nextAttempts,
        nextStatus,
        otpRow.id,
      );
      const remaining = Math.max(0, WORKER_CASH_OTP_MAX_ATTEMPTS - nextAttempts);
      appendAuditLog({
        transactionId: tx.id,
        workerId: tx.worker_id,
        builderId: tx.builder_id,
        actorUid: params.payerId,
        actorRole,
        eventType: 'WORKER_CODE_VERIFICATION_FAILED',
        details: {
          otpId: otpRow.id,
          reason: 'INVALID_CODE',
          attemptCount: nextAttempts,
          remainingAttempts: remaining,
        },
        nowIso,
      });
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: remaining === 0 ? 429 : 400,
        codeError: remaining === 0 ? 'CODE_LOCKED' : 'INVALID_CODE',
        remainingAttempts: remaining,
        error:
          remaining > 0
            ? `Incorrect 6-digit code for this transaction (${remaining} attempt${remaining === 1 ? '' : 's'} remaining). Confirm the code directly with ${tx.worker_name}.`
            : 'Incorrect code. Maximum attempts reached—ask the worker to generate a new 6-digit code.',
      };
    }

    // Atomically consume single-use code & advance ONLY to CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION.
    // BUSINESS RULE: Code verification is NOT final payment confirmation and does NOT start the 2-hour window.
    const consumeRes = db
      .prepare(
        `UPDATE worker_cash_otps
         SET status = 'CONSUMED', consumed_at = ?, attempt_count = attempt_count + 1
         WHERE id = ? AND status = 'ACTIVE'`,
      )
      .run(nowIso, otpRow.id);

    if (consumeRes.changes !== 1) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'CODE_ALREADY_USED',
        error: 'This cash handover code was already used.',
      };
    }

    const txUpd = db
      .prepare(
        `UPDATE cash_payment_transactions
         SET status = 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION',
             otp_id = ?,
             code_verified_at = ?,
             updated_at = ?
         WHERE id = ? AND status = 'PENDING_CASH_HANDOVER'`,
      )
      .run(otpRow.id, nowIso, nowIso, tx.id);

    if (txUpd.changes !== 1) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'CODE_ALREADY_VERIFIED',
        error: 'This cash payment transaction was already verified or closed.',
      };
    }

    appendAuditLog({
      transactionId: tx.id,
      workerId: tx.worker_id,
      builderId: tx.builder_id,
      actorUid: params.payerId,
      actorRole,
      eventType: 'WORKER_CODE_VERIFIED',
      details: {
        otpId: otpRow.id,
        transactionReference: tx.transaction_reference,
        payerRole: actorRole,
        statusAfter: 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION',
        isDemo: Boolean(tx.is_demo),
      },
      nowIso,
    });

    const updatedRow = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(tx.id) as unknown as JoinedTransactionRow;

    db.exec('COMMIT');
    return {
      ok: true,
      message: `Handover code verified for ${tx.worker_name}. Payment is NOT confirmed yet—click "CONFIRM CASH PAYMENT" to explicitly confirm and start the two-hour decision window.`,
      transaction: mapJoinedRow(updatedRow, nowMs),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * STAGE 4 (Payer — Builder OR Contractor): Explicit payer confirmation AFTER code verification.
 * Transitions CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION -> PAYER_CONFIRMED_REVERSIBLE and sets
 * the server-side two-hour reversal deadline (payerConfirmedAt + 2 hours).
 */
export function confirmCashPaymentByPayer(params: {
  transactionId: string;
  payerId: string;
  payerRole?: CashPaymentPayerRole;
  isDemo?: boolean;
  nowMs?: number;
}):
  | { ok: true; message: string; transaction: CashPaymentTransactionDTO }
  | { ok: false; statusCode: number; codeError: string; error: string } {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const reversalDeadlineIso = new Date(nowMs + PAYER_REVERSAL_WINDOW_MS).toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    autoLockExpiredInOpenTransaction(nowMs);

    const tx = db
      .prepare(
        `SELECT id, transaction_reference, builder_id, payer_role, is_demo, worker_id, worker_name, amount_inr, status
         FROM cash_payment_transactions
         WHERE id = ?`,
      )
      .get(params.transactionId) as
      | {
          id: string;
          transaction_reference: string;
          builder_id: string;
          payer_role: CashPaymentPayerRole;
          is_demo: number;
          worker_id: string;
          worker_name: string;
          amount_inr: number;
          status: CashPaymentStatus;
        }
      | undefined;

    if (!tx) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 404,
        codeError: 'TRANSACTION_NOT_FOUND',
        error: 'Cash payment transaction was not found.',
      };
    }

    if (tx.builder_id !== params.payerId) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'ACCESS_DENIED',
        error: 'Only the original Builder or Contractor who initiated this cash payment may confirm it.',
      };
    }

    if (typeof params.isDemo === 'boolean' && Boolean(tx.is_demo) !== params.isDemo) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'DEMO_ISOLATION_MISMATCH',
        error: 'Demo and production cash transactions are strictly isolated.',
      };
    }

    if (tx.status === 'PENDING_CASH_HANDOVER') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'CODE_VERIFICATION_REQUIRED',
        error: 'Verify the worker-generated 6-digit cash handover code before confirming payment.',
      };
    }

    if (tx.status === 'PAYER_CONFIRMED_REVERSIBLE' || tx.status === 'LOCKED' || tx.status === 'CONFIRMED') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'ALREADY_CONFIRMED',
        error: 'This cash payment has already been confirmed.',
      };
    }

    if (tx.status === 'REVERSED') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'TRANSACTION_REVERSED',
        error: 'This cash payment was reversed and cannot be re-confirmed. Initiate a new cash payment if needed.',
      };
    }

    if (tx.status !== 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'INVALID_STATUS_TRANSITION',
        error: `Cannot confirm cash payment because its status is ${tx.status}.`,
      };
    }

    const actorRole: CashPaymentPayerRole = params.payerRole || tx.payer_role || 'builder';

    const upd = db
      .prepare(
        `UPDATE cash_payment_transactions
         SET status = 'PAYER_CONFIRMED_REVERSIBLE',
             payer_confirmed_at = ?,
             reversal_deadline_at = ?,
             updated_at = ?
         WHERE id = ? AND status = 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION'`,
      )
      .run(nowIso, reversalDeadlineIso, nowIso, tx.id);

    if (upd.changes !== 1) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'ALREADY_CONFIRMED',
        error: 'This cash payment was already confirmed.',
      };
    }

    appendAuditLog({
      transactionId: tx.id,
      workerId: tx.worker_id,
      builderId: tx.builder_id,
      actorUid: params.payerId,
      actorRole,
      eventType: 'PAYER_CONFIRMED_CASH_PAYMENT',
      details: {
        transactionReference: tx.transaction_reference,
        payerId: params.payerId,
        payerRole: actorRole,
        amountInr: tx.amount_inr,
        payerConfirmedAt: nowIso,
        reversalDeadline: reversalDeadlineIso,
        statusAfter: 'PAYER_CONFIRMED_REVERSIBLE',
        isDemo: Boolean(tx.is_demo),
      },
      nowIso,
    });

    const updatedRow = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(tx.id) as unknown as JoinedTransactionRow;

    db.exec('COMMIT');
    return {
      ok: true,
      message: `Cash payment of ₹${Math.round(tx.amount_inr).toLocaleString('en-IN')} to ${tx.worker_name} confirmed. A two-hour decision window is now active before permanent locking.`,
      transaction: mapJoinedRow(updatedRow, nowMs),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * TWO-HOUR REVERSAL WINDOW (Payer — Builder OR Contractor):
 * Allows ONLY the original authorized payer to reverse their confirmation strictly before
 * the server-side reversal_deadline_at. Preserves full audit history (never deletes).
 * Automatically locks and rejects if the two-hour deadline has elapsed.
 */
export function reverseCashPaymentConfirmation(params: {
  transactionId: string;
  payerId: string;
  payerRole?: CashPaymentPayerRole;
  reason?: string;
  isDemo?: boolean;
  nowMs?: number;
}):
  | { ok: true; message: string; transaction: CashPaymentTransactionDTO }
  | { ok: false; statusCode: number; codeError: string; error: string } {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanReason =
    (params.reason || '').trim().slice(0, 500) ||
    'Payer reversed cash payment confirmation within the two-hour decision window.';

  db.exec('BEGIN IMMEDIATE');
  try {
    // Server-side deadline check first: lock any transaction whose 2-hour window already expired
    autoLockExpiredInOpenTransaction(nowMs);

    const tx = db
      .prepare(
        `SELECT id, transaction_reference, builder_id, payer_role, is_demo, worker_id, worker_name, amount_inr, status, payer_confirmed_at, reversal_deadline_at
         FROM cash_payment_transactions
         WHERE id = ?`,
      )
      .get(params.transactionId) as
      | {
          id: string;
          transaction_reference: string;
          builder_id: string;
          payer_role: CashPaymentPayerRole;
          is_demo: number;
          worker_id: string;
          worker_name: string;
          amount_inr: number;
          status: CashPaymentStatus;
          payer_confirmed_at: string | null;
          reversal_deadline_at: string | null;
        }
      | undefined;

    if (!tx) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 404,
        codeError: 'TRANSACTION_NOT_FOUND',
        error: 'Cash payment transaction was not found.',
      };
    }

    if (tx.builder_id !== params.payerId) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'ACCESS_DENIED',
        error: 'Only the original authorized payer may reverse this cash payment confirmation.',
      };
    }

    if (typeof params.isDemo === 'boolean' && Boolean(tx.is_demo) !== params.isDemo) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'DEMO_ISOLATION_MISMATCH',
        error: 'Demo and production cash transactions are strictly isolated.',
      };
    }

    if (tx.status === 'LOCKED') {
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'TRANSACTION_LOCKED',
        error:
          'The two-hour decision window has expired and this transaction is permanently LOCKED. Use the formal dispute-resolution process if further review is required.',
      };
    }

    if (tx.status === 'REVERSED') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'ALREADY_REVERSED',
        error: 'This cash payment confirmation has already been reversed.',
      };
    }

    if (tx.status !== 'PAYER_CONFIRMED_REVERSIBLE') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'CANNOT_REVERSE',
        error: `Cannot reverse a cash payment with status ${tx.status}.`,
      };
    }

    // Explicit belt-and-suspenders server clock check against reversal_deadline_at
    if (!tx.reversal_deadline_at || nowMs >= Date.parse(tx.reversal_deadline_at)) {
      db.prepare(
        `UPDATE cash_payment_transactions
         SET status = 'LOCKED', locked_at = ?, updated_at = ?
         WHERE id = ? AND status = 'PAYER_CONFIRMED_REVERSIBLE'`,
      ).run(nowIso, nowIso, tx.id);
      appendAuditLog({
        transactionId: tx.id,
        workerId: tx.worker_id,
        builderId: tx.builder_id,
        actorUid: 'system_lock_enforcer',
        actorRole: 'system',
        eventType: 'AUTO_LOCKED_AFTER_REVERSAL_WINDOW',
        details: {
          transactionReference: tx.transaction_reference,
          reversalDeadlineAt: tx.reversal_deadline_at,
          lockedAt: nowIso,
          triggeredByLateReversalAttempt: true,
        },
        nowIso,
      });
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'REVERSAL_WINDOW_EXPIRED',
        error:
          'The two-hour decision window has expired. This transaction is now LOCKED and cannot be reversed.',
      };
    }

    const actorRole: CashPaymentPayerRole = params.payerRole || tx.payer_role || 'builder';

    const upd = db
      .prepare(
        `UPDATE cash_payment_transactions
         SET status = 'REVERSED',
             reversed_at = ?,
             reversal_reason = ?,
             updated_at = ?
         WHERE id = ? AND status = 'PAYER_CONFIRMED_REVERSIBLE'`,
      )
      .run(nowIso, cleanReason, nowIso, tx.id);

    if (upd.changes !== 1) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'CANNOT_REVERSE',
        error: 'Transaction state changed before reversal could be recorded.',
      };
    }

    appendAuditLog({
      transactionId: tx.id,
      workerId: tx.worker_id,
      builderId: tx.builder_id,
      actorUid: params.payerId,
      actorRole,
      eventType: 'PAYER_REVERSED_CONFIRMATION',
      details: {
        transactionReference: tx.transaction_reference,
        payerId: params.payerId,
        payerRole: actorRole,
        amountInr: tx.amount_inr,
        originalPayerConfirmedAt: tx.payer_confirmed_at,
        reversalDeadlineAt: tx.reversal_deadline_at,
        reversedAt: nowIso,
        reason: cleanReason,
        statusAfter: 'REVERSED',
        isDemo: Boolean(tx.is_demo),
      },
      nowIso,
    });

    const updatedRow = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(tx.id) as unknown as JoinedTransactionRow;

    db.exec('COMMIT');
    return {
      ok: true,
      message: `Cash payment confirmation for ${tx.transaction_reference} has been reversed. Full confirmation and reversal history is preserved in the shared ledger.`,
      transaction: mapJoinedRow(updatedRow, nowMs),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

export function cancelPendingCashPaymentRequest(params: {
  transactionId: string;
  payerId: string;
  isDemo?: boolean;
  nowMs?: number;
}):
  | { ok: true; message: string; transaction: CashPaymentTransactionDTO }
  | { ok: false; statusCode: number; codeError: string; error: string } {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    autoLockExpiredInOpenTransaction(nowMs);

    const tx = db
      .prepare(
        `SELECT id, transaction_reference, builder_id, payer_role, is_demo, worker_id, status
         FROM cash_payment_transactions
         WHERE id = ?`,
      )
      .get(params.transactionId) as
      | {
          id: string;
          transaction_reference: string;
          builder_id: string;
          payer_role: CashPaymentPayerRole;
          is_demo: number;
          worker_id: string;
          status: CashPaymentStatus;
        }
      | undefined;

    if (!tx) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 404,
        codeError: 'TRANSACTION_NOT_FOUND',
        error: 'Cash payment request was not found.',
      };
    }

    if (tx.builder_id !== params.payerId) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'ACCESS_DENIED',
        error: 'Only the payer who created this request can cancel it.',
      };
    }

    if (typeof params.isDemo === 'boolean' && Boolean(tx.is_demo) !== params.isDemo) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'DEMO_ISOLATION_MISMATCH',
        error: 'Demo and production transactions are isolated.',
      };
    }

    if (
      tx.status !== 'PENDING_CASH_HANDOVER' &&
      tx.status !== 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION'
    ) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'CANNOT_CANCEL',
        error: `Cannot cancel a cash payment with status ${tx.status}.`,
      };
    }

    db.prepare(
      `UPDATE worker_cash_otps SET status = 'SUPERSEDED' WHERE transaction_id = ? AND status = 'ACTIVE'`,
    ).run(tx.id);

    db.prepare(
      `UPDATE cash_payment_transactions SET status = 'CANCELLED', updated_at = ? WHERE id = ?`,
    ).run(nowIso, tx.id);

    appendAuditLog({
      transactionId: tx.id,
      workerId: tx.worker_id,
      builderId: tx.builder_id,
      actorUid: params.payerId,
      actorRole: tx.payer_role || 'builder',
      eventType: 'PAYMENT_CANCELLED',
      details: { transactionReference: tx.transaction_reference, previousStatus: tx.status },
      nowIso,
    });

    const updatedRow = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(tx.id) as unknown as JoinedTransactionRow;

    db.exec('COMMIT');
    return {
      ok: true,
      message: 'Unconfirmed cash payment request cancelled.',
      transaction: mapJoinedRow(updatedRow, nowMs),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * Returns non-secret metadata for the worker's currently active cash OTP (never returns the code after generation,
 * and strictly scoped to the worker's own ID).
 */
export function getActiveWorkerCashOtpMeta(
  workerId: string,
  nowMsOrOptions: number | { isDemo?: boolean; nowMs?: number } = Date.now(),
) {
  const db = getCashPaymentDb();
  const nowMs =
    typeof nowMsOrOptions === 'number' ? nowMsOrOptions : (nowMsOrOptions.nowMs ?? Date.now());
  const isDemoInt =
    typeof nowMsOrOptions === 'object' && nowMsOrOptions.isDemo ? 1 : 0;

  const row = db
    .prepare(
      `SELECT id, worker_id, worker_name, status, attempt_count, created_at, expires_at, consumed_at
       FROM worker_cash_otps
       WHERE worker_id = ? AND transaction_id IS NULL AND is_demo = ?
       ORDER BY created_at DESC
       LIMIT 1`,
    )
    .get(workerId, isDemoInt) as
    | {
        id: string;
        worker_id: string;
        worker_name: string;
        status: CashOtpStatus;
        attempt_count: number;
        created_at: string;
        expires_at: string;
        consumed_at: string | null;
      }
    | undefined;

  if (!row) return null;

  const expiresMs = Date.parse(row.expires_at);
  const effectiveStatus: CashOtpStatus =
    row.status === 'ACTIVE' && expiresMs <= nowMs ? 'EXPIRED' : row.status;

  return {
    otpId: row.id,
    workerId: row.worker_id,
    workerName: row.worker_name,
    status: effectiveStatus,
    attemptCount: row.attempt_count,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    consumedAt: row.consumed_at,
    remainingSeconds:
      effectiveStatus === 'ACTIVE' ? Math.max(0, Math.ceil((expiresMs - nowMs) / 1000)) : 0,
  };
}

export interface InitiateCashPaymentParams {
  builderId: string;
  builderName: string;
  payerRole?: CashPaymentPayerRole;
  isDemo?: boolean;
  workerId: string;
  workerName: string;
  workerPhoneRaw: string;
  siteId: string;
  siteName: string;
  amountInr: number;
  otpCode: string;
  idempotencyKey?: string;
  delayMinutesOverride?: number; // Strictly internal test hook (clamped 120-180 in production)
  deadlineHoursOverride?: number; // Strictly internal test hook
  nowMs?: number;
}

/**
 * PART 2 (Builder-side Stage 1): Atomically verifies the selected worker's single-use 6-digit OTP,
 * consumes it, records the cash payment as AWAITING_WORKER_CONFIRMATION, schedules the delayed
 * Twilio confirmation SMS (default 2h 30m), and writes audit log entries.
 */
export function initiateCashPaymentStage1(params: InitiateCashPaymentParams):
  | {
      ok: true;
      idempotentReplay: boolean;
      message: string;
      transaction: CashPaymentTransactionDTO;
    }
  | {
      ok: false;
      statusCode: number;
      codeError: string;
      remainingAttempts?: number;
      retryAfterSeconds?: number;
      error: string;
    } {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // 1. Validate inputs strictly on the server
  if (
    !params.builderId.trim() ||
    !params.workerId.trim() ||
    !params.siteId.trim() ||
    !params.siteName.trim()
  ) {
    return {
      ok: false,
      statusCode: 400,
      codeError: 'INVALID_PAYMENT_DETAILS',
      error: 'Valid builder, worker, and site identifiers are required.',
    };
  }

  if (!Number.isFinite(params.amountInr) || params.amountInr < 1 || params.amountInr > 500_000) {
    return {
      ok: false,
      statusCode: 400,
      codeError: 'INVALID_AMOUNT',
      error: 'Enter a valid cash payment amount between ₹1 and ₹5,00,000.',
    };
  }

  const payerRole: CashPaymentPayerRole =
    params.payerRole === 'contractor' ? 'contractor' : 'builder';
  const isDemoInt = params.isDemo ? 1 : 0;

  const normalizedPhone = normalizePhoneE164(params.workerPhoneRaw || '');
  if (!normalizedPhone && !params.isDemo) {
    return {
      ok: false,
      statusCode: 400,
      codeError: 'INVALID_WORKER_PHONE',
      error:
        'A valid worker phone number in E.164 format (e.g. +919876543210) is required to schedule Stage 2 Twilio SMS confirmation.',
    };
  }
  const workerPhoneE164 = normalizedPhone || '';

  const cleanOtp = (params.otpCode || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    return {
      ok: false,
      statusCode: 400,
      codeError: 'INVALID_OTP_FORMAT',
      error: 'Enter the 6-digit verification OTP displayed in the worker portal.',
    };
  }

  const cleanIdempotencyKey =
    typeof params.idempotencyKey === 'string' && params.idempotencyKey.trim().length >= 4
      ? params.idempotencyKey.trim().slice(0, 128)
      : null;

  // 2. Idempotency check BEFORE consuming rate limit or OTP
  if (cleanIdempotencyKey) {
    const existingRow = db
      .prepare(
        `${SELECT_JOINED_TX_SQL}
         WHERE t.builder_id = ? AND t.idempotency_key = ?
         LIMIT 1`,
      )
      .get(params.builderId, cleanIdempotencyKey) as JoinedTransactionRow | undefined;

    if (existingRow) {
      return {
        ok: true,
        idempotentReplay: true,
        message:
          'Cash payment initiated successfully. Final confirmation will be requested from the worker shortly.',
        transaction: mapJoinedRow(existingRow),
      };
    }
  }

  // 3. Rate limit OTP verification attempts per (builder, worker)
  const rate = checkRateLimit(
    `cashverify:${params.builderId}:${params.workerId}`,
    CASH_OTP_MAX_VERIFY_ATTEMPTS_PER_WINDOW,
    CASH_OTP_RATE_WINDOW_MS,
    nowMs,
  );
  if (!rate.allowed) {
    appendAuditLog({
      workerId: params.workerId,
      builderId: params.builderId,
      actorUid: params.builderId,
      actorRole: 'builder',
      eventType: 'PAYMENT_INITIATION_FAILED',
      details: { reason: 'RATE_LIMITED', siteId: params.siteId, amountInr: params.amountInr },
      nowIso,
    });
    return {
      ok: false,
      statusCode: 429,
      codeError: 'RATE_LIMITED',
      retryAfterSeconds: rate.retryAfterSeconds,
      error: `Too many OTP verification attempts for this worker. Wait ${rate.retryAfterSeconds}s and try again.`,
    };
  }

  // 4. Atomic OTP lookup, verification, consumption, transaction & scheduled SMS creation
  db.exec('BEGIN IMMEDIATE');
  try {
    // Re-check idempotency inside lock to eliminate race conditions
    if (cleanIdempotencyKey) {
      const lockedExisting = db
        .prepare(
          `${SELECT_JOINED_TX_SQL}
           WHERE t.builder_id = ? AND t.idempotency_key = ?
           LIMIT 1`,
        )
        .get(params.builderId, cleanIdempotencyKey) as JoinedTransactionRow | undefined;
      if (lockedExisting) {
        db.exec('COMMIT');
        return {
          ok: true,
          idempotentReplay: true,
          message:
            'Cash payment initiated successfully. Final confirmation will be requested from the worker shortly.',
          transaction: mapJoinedRow(lockedExisting),
        };
      }
    }

    // Fetch ONLY the latest standalone OTP belonging exclusively to the selected worker & demo scope
    const otpRow = db
      .prepare(
        `SELECT id, worker_id, hashed_otp, salt, status, attempt_count, expires_at, consumed_at
         FROM worker_cash_otps
         WHERE worker_id = ? AND transaction_id IS NULL AND is_demo = ?
         ORDER BY created_at DESC
         LIMIT 1`,
      )
      .get(params.workerId, isDemoInt) as
      | {
          id: string;
          worker_id: string;
          hashed_otp: string;
          salt: string;
          status: CashOtpStatus;
          attempt_count: number;
          expires_at: string;
          consumed_at: string | null;
        }
      | undefined;

    if (!otpRow) {
      appendAuditLog({
        workerId: params.workerId,
        builderId: params.builderId,
        actorUid: params.builderId,
        actorRole: 'builder',
        eventType: 'OTP_VERIFICATION_FAILED',
        details: { reason: 'OTP_NOT_FOUND', siteId: params.siteId, amountInr: params.amountInr },
        nowIso,
      });
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: 404,
        codeError: 'OTP_NOT_FOUND',
        error:
          'No active cash payment OTP exists for this worker. Ask the worker to generate a 6-digit OTP in their portal.',
      };
    }

    if (otpRow.status === 'CONSUMED') {
      appendAuditLog({
        workerId: params.workerId,
        builderId: params.builderId,
        actorUid: params.builderId,
        actorRole: 'builder',
        eventType: 'OTP_VERIFICATION_FAILED',
        details: { otpId: otpRow.id, reason: 'OTP_ALREADY_USED', siteId: params.siteId },
        nowIso,
      });
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'OTP_ALREADY_USED',
        error:
          'This worker OTP has already been used for a cash payment. Ask the worker to generate a new 6-digit OTP.',
      };
    }

    if (otpRow.status === 'LOCKED' || otpRow.attempt_count >= WORKER_CASH_OTP_MAX_ATTEMPTS) {
      appendAuditLog({
        workerId: params.workerId,
        builderId: params.builderId,
        actorUid: params.builderId,
        actorRole: 'builder',
        eventType: 'OTP_VERIFICATION_FAILED',
        details: { otpId: otpRow.id, reason: 'OTP_LOCKED', siteId: params.siteId },
        nowIso,
      });
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: 429,
        codeError: 'OTP_LOCKED',
        error:
          'This worker OTP was locked after too many incorrect attempts. Ask the worker to generate a fresh code.',
      };
    }

    if (otpRow.status === 'EXPIRED' || Date.parse(otpRow.expires_at) <= nowMs) {
      db.prepare(`UPDATE worker_cash_otps SET status = 'EXPIRED' WHERE id = ?`).run(otpRow.id);
      appendAuditLog({
        workerId: params.workerId,
        builderId: params.builderId,
        actorUid: params.builderId,
        actorRole: 'builder',
        eventType: 'OTP_VERIFICATION_FAILED',
        details: { otpId: otpRow.id, reason: 'OTP_EXPIRED', siteId: params.siteId },
        nowIso,
      });
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: 410,
        codeError: 'OTP_EXPIRED',
        error: 'This worker cash OTP has expired. Ask the worker to generate a fresh 6-digit OTP.',
      };
    }

    if (otpRow.status !== 'ACTIVE') {
      appendAuditLog({
        workerId: params.workerId,
        builderId: params.builderId,
        actorUid: params.builderId,
        actorRole: 'builder',
        eventType: 'OTP_VERIFICATION_FAILED',
        details: { otpId: otpRow.id, reason: `OTP_STATUS_${otpRow.status}`, siteId: params.siteId },
        nowIso,
      });
      db.exec('COMMIT');
      return {
        ok: false,
        statusCode: 410,
        codeError: 'OTP_INACTIVE',
        error: 'This worker OTP is no longer active. Ask the worker for their latest 6-digit OTP.',
      };
    }

    // Timing-safe hash verification against the selected worker's OTP only
    const submittedHash = Buffer.from(hashCashOtp(cleanOtp, otpRow.salt), 'hex');
    const expectedHash = Buffer.from(otpRow.hashed_otp, 'hex');
    const isMatch =
      submittedHash.length === expectedHash.length &&
      crypto.timingSafeEqual(submittedHash, expectedHash);

    if (!isMatch) {
      const nextAttempts = otpRow.attempt_count + 1;
      const nextStatus: CashOtpStatus =
        nextAttempts >= WORKER_CASH_OTP_MAX_ATTEMPTS ? 'LOCKED' : 'ACTIVE';
      db.prepare(
        `UPDATE worker_cash_otps SET attempt_count = ?, status = ? WHERE id = ?`,
      ).run(nextAttempts, nextStatus, otpRow.id);

      const remaining = Math.max(0, WORKER_CASH_OTP_MAX_ATTEMPTS - nextAttempts);
      appendAuditLog({
        workerId: params.workerId,
        builderId: params.builderId,
        actorUid: params.builderId,
        actorRole: 'builder',
        eventType: 'OTP_VERIFICATION_FAILED',
        details: {
          otpId: otpRow.id,
          reason: 'INVALID_OTP',
          attemptCount: nextAttempts,
          remainingAttempts: remaining,
          siteId: params.siteId,
          amountInr: params.amountInr,
        },
        nowIso,
      });
      db.exec('COMMIT');

      return {
        ok: false,
        statusCode: remaining === 0 ? 429 : 400,
        codeError: remaining === 0 ? 'OTP_LOCKED' : 'INVALID_OTP',
        remainingAttempts: remaining,
        error:
          remaining > 0
            ? `Incorrect worker OTP. Verify you selected the right worker and entered their current 6-digit code (${remaining} attempt${remaining === 1 ? '' : 's'} remaining).`
            : 'Incorrect OTP. Maximum attempts reached—ask the worker to generate a new 6-digit OTP.',
      };
    }

    // Atomically consume OTP (guarding status='ACTIVE')
    const consumeRes = db
      .prepare(
        `UPDATE worker_cash_otps
         SET status = 'CONSUMED', consumed_at = ?, attempt_count = attempt_count + 1
         WHERE id = ? AND status = 'ACTIVE'`,
      )
      .run(nowIso, otpRow.id);

    if (consumeRes.changes !== 1) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'OTP_ALREADY_USED',
        error: 'This worker OTP was already consumed.',
      };
    }

    // Schedule delayed Stage 2 Twilio SMS (default 150 min = 2h 30m, configurable 120–180 min)
    const delayMinutes =
      typeof params.delayMinutesOverride === 'number' && params.delayMinutesOverride >= 0
        ? params.delayMinutesOverride
        : envConfig.cashConfirmationSmsDelayMinutes;
    const deadlineHours =
      typeof params.deadlineHoursOverride === 'number' && params.deadlineHoursOverride > 0
        ? params.deadlineHoursOverride
        : envConfig.cashConfirmationResponseDeadlineHours;

    const scheduledMs = nowMs + delayMinutes * 60_000;
    const deadlineMs = scheduledMs + deadlineHours * 3_600_000;
    const scheduledIso = new Date(scheduledMs).toISOString();
    const deadlineIso = new Date(deadlineMs).toISOString();

    const txId = makeId('ctx');
    const txRef = makeTransactionReference(nowMs);
    const notifId = makeId('cnot');
    const roundedAmount = Math.round(params.amountInr * 100) / 100;
    const welfareDueIso = new Date(nowMs + WELFARE_CHECK_DELAY_MS).toISOString();

    db.prepare(
      `INSERT INTO cash_payment_transactions (
        id, transaction_reference, idempotency_key,
        builder_id, builder_name, payer_role, is_demo,
        worker_id, worker_name, worker_phone_e164,
        site_id, site_name, amount_inr, payment_method, status, otp_id,
        initiated_at, scheduled_confirmation_at, response_deadline_at,
        welfare_check_enabled, welfare_check_started_at, welfare_check_due_at, welfare_check_status,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'CASH', 'AWAITING_WORKER_CONFIRMATION', ?, ?, ?, ?, 1, ?, ?, 'PENDING', ?, ?)`,
    ).run(
      txId,
      txRef,
      cleanIdempotencyKey,
      params.builderId,
      params.builderName.slice(0, 100),
      payerRole,
      isDemoInt,
      params.workerId,
      params.workerName.slice(0, 100),
      workerPhoneE164,
      params.siteId,
      params.siteName.slice(0, 140),
      roundedAmount,
      otpRow.id,
      nowIso,
      scheduledIso,
      deadlineIso,
      nowIso,
      welfareDueIso,
      nowIso,
      nowIso,
    );

    if (!params.isDemo && workerPhoneE164) {
      db.prepare(
        `INSERT INTO cash_payment_notifications (
          id, transaction_id, worker_id, recipient_phone_e164,
          notification_type, scheduled_at, sent_at, delivery_status,
          twilio_message_sid, retry_count, max_retries, next_retry_at, last_error,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'CASH_PAYMENT_CONFIRMATION_SMS', ?, NULL, 'SCHEDULED', NULL, 0, 3, NULL, NULL, ?, ?)`,
      ).run(notifId, txId, params.workerId, workerPhoneE164, scheduledIso, nowIso, nowIso);
    }

    appendAuditLog({
      transactionId: txId,
      workerId: params.workerId,
      builderId: params.builderId,
      actorUid: params.builderId,
      actorRole: payerRole,
      eventType: 'OTP_VERIFICATION_SUCCEEDED',
      details: { otpId: otpRow.id, transactionReference: txRef, payerRole, isDemo: Boolean(params.isDemo) },
      nowIso,
    });

    appendAuditLog({
      transactionId: txId,
      workerId: params.workerId,
      builderId: params.builderId,
      actorUid: params.builderId,
      actorRole: payerRole,
      eventType: 'PAYMENT_INITIATED',
      details: {
        transactionReference: txRef,
        payerRole,
        isDemo: Boolean(params.isDemo),
        siteId: params.siteId,
        siteName: params.siteName,
        amountInr: roundedAmount,
        paymentMethod: 'CASH',
        status: 'AWAITING_WORKER_CONFIRMATION',
      },
      nowIso,
    });

    if (!params.isDemo && workerPhoneE164) {
      appendAuditLog({
        transactionId: txId,
        workerId: params.workerId,
        builderId: params.builderId,
        actorUid: params.builderId,
        actorRole: 'system',
        eventType: 'SMS_SCHEDULED',
        details: {
          notificationId: notifId,
          maskedPhone: maskPhoneNumber(workerPhoneE164),
          scheduledAt: scheduledIso,
          delayMinutes,
        },
        nowIso,
      });
    }

    const createdRow = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(txId) as unknown as JoinedTransactionRow;

    db.exec('COMMIT');

    return {
      ok: true,
      idempotentReplay: false,
      message:
        'Cash payment initiated successfully. Final confirmation will be requested from the worker shortly.',
      transaction: mapJoinedRow(createdRow),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // already rolled back
    }
    throw err;
  }
}

/**
 * PART 3 (Worker Stage 2 — Confirm Receipt): Worker confirms they actually received the cash.
 */
export function workerConfirmCashPayment(params: {
  transactionId: string;
  workerUid: string;
  nowMs?: number;
}):
  | { ok: true; transaction: CashPaymentTransactionDTO }
  | { ok: false; statusCode: number; codeError: string; error: string } {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const tx = db
      .prepare(
        `SELECT id, transaction_reference, builder_id, worker_id, amount_inr, status
         FROM cash_payment_transactions
         WHERE id = ?`,
      )
      .get(params.transactionId) as
      | {
          id: string;
          transaction_reference: string;
          builder_id: string;
          worker_id: string;
          amount_inr: number;
          status: CashPaymentStatus;
        }
      | undefined;

    if (!tx) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 404,
        codeError: 'TRANSACTION_NOT_FOUND',
        error: 'Cash payment transaction was not found.',
      };
    }

    if (tx.worker_id !== params.workerUid) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'ACCESS_DENIED',
        error: 'Only the assigned worker can confirm receipt of this cash payment.',
      };
    }

    if (tx.status === 'CONFIRMED') {
      const existingRow = db
        .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
        .get(tx.id) as unknown as JoinedTransactionRow;
      db.exec('COMMIT');
      return { ok: true, transaction: mapJoinedRow(existingRow) };
    }

    if (tx.status !== 'AWAITING_WORKER_CONFIRMATION') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'INVALID_STATUS_TRANSITION',
        error: `Transaction is currently ${tx.status} and cannot be marked confirmed.`,
      };
    }

    db.prepare(
      `UPDATE cash_payment_transactions
       SET status = 'CONFIRMED',
           worker_confirmed_at = ?,
           worker_response = 'RECEIVED',
           updated_at = ?
       WHERE id = ? AND status = 'AWAITING_WORKER_CONFIRMATION'`,
    ).run(nowIso, nowIso, tx.id);

    appendAuditLog({
      transactionId: tx.id,
      workerId: tx.worker_id,
      builderId: tx.builder_id,
      actorUid: params.workerUid,
      actorRole: 'worker',
      eventType: 'WORKER_CONFIRMED',
      details: {
        transactionReference: tx.transaction_reference,
        amountInr: tx.amount_inr,
        confirmedByWorkerId: params.workerUid,
        confirmedAt: nowIso,
      },
      nowIso,
    });

    const updatedRow = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(tx.id) as unknown as JoinedTransactionRow;

    db.exec('COMMIT');
    return { ok: true, transaction: mapJoinedRow(updatedRow) };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * PART 3 (Worker Stage 2 — Dispute Non-Receipt): Worker reports they did NOT receive the cash.
 * Creates an OPEN dispute record (never auto-resolved) and logs audit trail for builder/admin.
 */
export function workerDisputeCashPayment(params: {
  transactionId: string;
  workerUid: string;
  reason?: string;
  nowMs?: number;
}):
  | { ok: true; transaction: CashPaymentTransactionDTO; disputeId: string }
  | { ok: false; statusCode: number; codeError: string; error: string } {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanReason =
    (params.reason || '').trim().slice(0, 500) ||
    'Worker reported cash payment was not received during Stage 2 verification.';

  db.exec('BEGIN IMMEDIATE');
  try {
    const tx = db
      .prepare(
        `SELECT id, transaction_reference, builder_id, worker_id, worker_name, site_id, site_name, amount_inr, status
         FROM cash_payment_transactions
         WHERE id = ?`,
      )
      .get(params.transactionId) as
      | {
          id: string;
          transaction_reference: string;
          builder_id: string;
          worker_id: string;
          worker_name: string;
          site_id: string;
          site_name: string;
          amount_inr: number;
          status: CashPaymentStatus;
        }
      | undefined;

    if (!tx) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 404,
        codeError: 'TRANSACTION_NOT_FOUND',
        error: 'Cash payment transaction was not found.',
      };
    }

    if (tx.worker_id !== params.workerUid) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'ACCESS_DENIED',
        error: 'Only the assigned worker can dispute this cash payment.',
      };
    }

    if (tx.status !== 'AWAITING_WORKER_CONFIRMATION' && tx.status !== 'NO_RESPONSE') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'INVALID_STATUS_TRANSITION',
        error: `Transaction is already ${tx.status} and cannot be disputed.`,
      };
    }

    const disputeId = makeId('cdisp');
    db.prepare(
      `INSERT INTO cash_payment_disputes (
        id, transaction_id, transaction_reference, builder_id, worker_id, worker_name,
        site_id, site_name, amount_inr, reason, status, resolution_note, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', NULL, ?, ?)`,
    ).run(
      disputeId,
      tx.id,
      tx.transaction_reference,
      tx.builder_id,
      tx.worker_id,
      tx.worker_name,
      tx.site_id,
      tx.site_name,
      tx.amount_inr,
      cleanReason,
      nowIso,
      nowIso,
    );

    db.prepare(
      `UPDATE cash_payment_transactions
       SET status = 'DISPUTED',
           worker_response = 'NOT_RECEIVED',
           dispute_reason = ?,
           dispute_id = ?,
           updated_at = ?
       WHERE id = ?`,
    ).run(cleanReason, disputeId, nowIso, tx.id);

    appendAuditLog({
      transactionId: tx.id,
      workerId: tx.worker_id,
      builderId: tx.builder_id,
      actorUid: params.workerUid,
      actorRole: 'worker',
      eventType: 'WORKER_DISPUTED',
      details: {
        transactionReference: tx.transaction_reference,
        disputeId,
        amountInr: tx.amount_inr,
        reason: cleanReason,
        builderAdminAlerted: true,
      },
      nowIso,
    });

    const updatedRow = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(tx.id) as unknown as JoinedTransactionRow;

    db.exec('COMMIT');
    return { ok: true, transaction: mapJoinedRow(updatedRow), disputeId };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * PART 3 & PART 4: Processes all due scheduled Twilio SMS confirmation notifications
 * (with atomic claim to prevent duplicates + retry backoff on failure) AND transitions
 * unanswered transactions past response_deadline_at to NO_RESPONSE (never auto-confirming).
 */
export async function processDueCashPaymentJobs(params?: {
  nowMs?: number;
  smsAdapter?: CashSmsDeliveryAdapter;
}): Promise<{
  smsAttempted: number;
  smsSent: number;
  smsFailed: number;
  noResponseMarked: number;
  lockedCount: number;
}> {
  const db = getCashPaymentDb();
  const nowMs = params?.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const smsFn = params?.smsAdapter || sendCashConfirmationSms;

  let smsAttempted = 0;
  let smsSent = 0;
  let smsFailed = 0;
  let noResponseMarked = 0;

  // 0. Automatically lock any PAYER_CONFIRMED_REVERSIBLE transaction whose 2-hour reversal deadline has elapsed
  const lockedCount = autoLockExpiredPayerConfirmations(nowMs);

  // 1. Find due notifications (SCHEDULED where scheduled_at <= now OR RETRY_PENDING where next_retry_at <= now)
  const dueRows = db
    .prepare(
      `SELECT
         n.id AS notif_id,
         n.transaction_id,
         n.worker_id,
         n.recipient_phone_e164,
         n.retry_count,
         n.max_retries,
         t.transaction_reference,
         t.builder_id,
         t.builder_name,
         t.site_name,
         t.amount_inr,
         t.status AS tx_status
        FROM cash_payment_notifications n
        INNER JOIN cash_payment_transactions t ON t.id = n.transaction_id
        WHERE t.is_demo = 0
          AND (
            (n.delivery_status = 'SCHEDULED' AND n.scheduled_at <= ?)
            OR (n.delivery_status = 'RETRY_PENDING' AND n.next_retry_at IS NOT NULL AND n.next_retry_at <= ?)
          )
        ORDER BY n.scheduled_at ASC
        LIMIT 25`,
    )
    .all(nowIso, nowIso) as Array<{
    notif_id: string;
    transaction_id: string;
    worker_id: string;
    recipient_phone_e164: string;
    retry_count: number;
    max_retries: number;
    transaction_reference: string;
    builder_id: string;
    builder_name: string;
    site_name: string;
    amount_inr: number;
    tx_status: CashPaymentStatus;
  }>;

  for (const job of dueRows) {
    // Atomically claim notification so concurrent scheduler ticks can NEVER send duplicate SMS
    const claim = db
      .prepare(
        `UPDATE cash_payment_notifications
         SET delivery_status = 'SENDING', updated_at = ?
         WHERE id = ? AND delivery_status IN ('SCHEDULED', 'RETRY_PENDING')`,
      )
      .run(nowIso, job.notif_id);

    if (claim.changes !== 1) {
      continue;
    }

    smsAttempted += 1;
    const delivery = await smsFn({
      toPhoneE164: job.recipient_phone_e164,
      amountInr: job.amount_inr,
      builderName: job.builder_name,
      siteName: job.site_name,
      portalUrl: envConfig.appUrl || undefined,
    });

    const finishIso = new Date(params?.nowMs ?? Date.now()).toISOString();

    if (delivery.delivered) {
      smsSent += 1;
      db.prepare(
        `UPDATE cash_payment_notifications
         SET delivery_status = 'SENT',
             sent_at = ?,
             twilio_message_sid = ?,
             last_error = NULL,
             next_retry_at = NULL,
             updated_at = ?
         WHERE id = ?`,
      ).run(finishIso, delivery.providerMessageId || null, finishIso, job.notif_id);

      appendAuditLog({
        transactionId: job.transaction_id,
        workerId: job.worker_id,
        builderId: job.builder_id,
        actorUid: 'system_scheduler',
        actorRole: 'system',
        eventType: 'SMS_SENT',
        details: {
          notificationId: job.notif_id,
          transactionReference: job.transaction_reference,
          maskedPhone: maskPhoneNumber(job.recipient_phone_e164),
          twilioMessageSid: delivery.providerMessageId || null,
          channel: delivery.channel,
        },
        nowIso: finishIso,
      });
    } else {
      smsFailed += 1;
      const nextRetryCount = job.retry_count + 1;
      const exhausted = nextRetryCount >= job.max_retries;
      const nextStatus: CashNotificationStatus = exhausted ? 'FAILED' : 'RETRY_PENDING';
      const backoffMs = SMS_RETRY_BASE_MS * Math.pow(2, Math.max(0, nextRetryCount - 1));
      const nextRetryIso = exhausted ? null : new Date(nowMs + backoffMs).toISOString();
      const safeError = (delivery.error || 'SMS delivery failed.').slice(0, 240);

      db.prepare(
        `UPDATE cash_payment_notifications
         SET delivery_status = ?,
             retry_count = ?,
             next_retry_at = ?,
             last_error = ?,
             updated_at = ?
         WHERE id = ?`,
      ).run(nextStatus, nextRetryCount, nextRetryIso, safeError, finishIso, job.notif_id);

      appendAuditLog({
        transactionId: job.transaction_id,
        workerId: job.worker_id,
        builderId: job.builder_id,
        actorUid: 'system_scheduler',
        actorRole: 'system',
        eventType: 'SMS_DELIVERY_FAILED',
        details: {
          notificationId: job.notif_id,
          transactionReference: job.transaction_reference,
          maskedPhone: maskPhoneNumber(job.recipient_phone_e164),
          retryCount: nextRetryCount,
          maxRetries: job.max_retries,
          nextStatus,
          nextRetryAt: nextRetryIso,
          error: safeError,
        },
        nowIso: finishIso,
      });
    }
  }

  // 2. Transition unanswered AWAITING_WORKER_CONFIRMATION transactions past deadline to NO_RESPONSE
  const expiredTxs = db
    .prepare(
      `SELECT id, transaction_reference, builder_id, worker_id, amount_inr, response_deadline_at
       FROM cash_payment_transactions
       WHERE status = 'AWAITING_WORKER_CONFIRMATION' AND response_deadline_at <= ?
       LIMIT 50`,
    )
    .all(nowIso) as Array<{
    id: string;
    transaction_reference: string;
    builder_id: string;
    worker_id: string;
    amount_inr: number;
    response_deadline_at: string;
  }>;

  for (const tx of expiredTxs) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const upd = db
        .prepare(
          `UPDATE cash_payment_transactions
           SET status = 'NO_RESPONSE', updated_at = ?
           WHERE id = ? AND status = 'AWAITING_WORKER_CONFIRMATION'`,
        )
        .run(nowIso, tx.id);

      if (upd.changes === 1) {
        noResponseMarked += 1;
        appendAuditLog({
          transactionId: tx.id,
          workerId: tx.worker_id,
          builderId: tx.builder_id,
          actorUid: 'system_scheduler',
          actorRole: 'system',
          eventType: 'NO_RESPONSE_TRANSITION',
          details: {
            transactionReference: tx.transaction_reference,
            amountInr: tx.amount_inr,
            responseDeadlineAt: tx.response_deadline_at,
            builderAdminNotified: true,
          },
          nowIso,
        });
      }
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // ignore
      }
      throw err;
    }
  }

  return { smsAttempted, smsSent, smsFailed, noResponseMarked, lockedCount };
}

export function listCashPaymentsForWorker(
  workerIdOrIds: string | string[],
  options?: { isDemo?: boolean; nowMs?: number },
): CashPaymentTransactionDTO[] {
  const nowMs = options?.nowMs ?? Date.now();
  autoLockExpiredPayerConfirmations(nowMs);
  const db = getCashPaymentDb();
  const ids = (Array.isArray(workerIdOrIds) ? workerIdOrIds : [workerIdOrIds])
    .map((id) => id.trim())
    .filter(Boolean);
  if (ids.length === 0) return [];
  const isDemoInt = options?.isDemo ? 1 : 0;
  const placeholders = ids.map(() => '?').join(', ');
  const rows = db
    .prepare(
      `${SELECT_JOINED_TX_SQL}
       WHERE t.worker_id IN (${placeholders}) AND t.is_demo = ?
       ORDER BY t.created_at DESC
       LIMIT 100`,
    )
    .all(...ids, isDemoInt) as unknown as JoinedTransactionRow[];
  return rows.map((row) => mapJoinedRow(row, nowMs));
}

export function listCashPaymentsForPayer(
  payerId: string,
  options?: { isDemo?: boolean; payerRole?: CashPaymentPayerRole; nowMs?: number },
): CashPaymentTransactionDTO[] {
  const nowMs = options?.nowMs ?? Date.now();
  autoLockExpiredPayerConfirmations(nowMs);
  const db = getCashPaymentDb();
  const isDemoInt = options?.isDemo ? 1 : 0;
  const rows = (
    options?.payerRole
      ? db
          .prepare(
            `${SELECT_JOINED_TX_SQL}
             WHERE t.builder_id = ? AND t.is_demo = ? AND t.payer_role = ?
             ORDER BY t.created_at DESC
             LIMIT 100`,
          )
          .all(payerId, isDemoInt, options.payerRole)
      : db
          .prepare(
            `${SELECT_JOINED_TX_SQL}
             WHERE t.builder_id = ? AND t.is_demo = ?
             ORDER BY t.created_at DESC
             LIMIT 100`,
          )
          .all(payerId, isDemoInt)
  ) as unknown as JoinedTransactionRow[];
  return rows.map((row) => mapJoinedRow(row, nowMs));
}

export function listCashPaymentsForBuilder(
  builderId: string,
  options?: { isDemo?: boolean; payerRole?: CashPaymentPayerRole; nowMs?: number },
): CashPaymentTransactionDTO[] {
  return listCashPaymentsForPayer(builderId, options);
}

export function getCashPaymentByIdAuthorized(params: {
  transactionId: string;
  callerUid: string;
  isAdmin: boolean;
  nowMs?: number;
}):
  | { ok: true; transaction: CashPaymentTransactionDTO }
  | { ok: false; statusCode: number; codeError: string; error: string } {
  const nowMs = params.nowMs ?? Date.now();
  autoLockExpiredPayerConfirmations(nowMs);
  const db = getCashPaymentDb();
  const row = db
    .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
    .get(params.transactionId) as JoinedTransactionRow | undefined;

  if (!row) {
    return {
      ok: false,
      statusCode: 404,
      codeError: 'TRANSACTION_NOT_FOUND',
      error: 'Cash payment transaction was not found.',
    };
  }

  if (
    !params.isAdmin &&
    row.builder_id !== params.callerUid &&
    row.worker_id !== params.callerUid &&
    !row.worker_id.startsWith(`${params.callerUid}::`)
  ) {
    return {
      ok: false,
      statusCode: 403,
      codeError: 'ACCESS_DENIED',
      error: 'You are not authorized to view this cash payment transaction.',
    };
  }

  return { ok: true, transaction: mapJoinedRow(row, nowMs) };
}

export function listAllCashPaymentsForAdmin(
  statusFilter?: string,
  options?: { isDemo?: boolean; nowMs?: number },
): {
  transactions: CashPaymentTransactionDTO[];
  summary: {
    total: number;
    awaitingConfirmation: number;
    confirmed: number;
    disputed: number;
    noResponse: number;
    reversed: number;
    locked: number;
    totalAmountInr: number;
  };
} {
  const nowMs = options?.nowMs ?? Date.now();
  autoLockExpiredPayerConfirmations(nowMs);
  const db = getCashPaymentDb();
  const isDemoInt = options?.isDemo ? 1 : 0;
  const validStatuses: CashPaymentStatus[] = [
    'PENDING_CASH_HANDOVER',
    'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION',
    'PAYER_CONFIRMED_REVERSIBLE',
    'REVERSED',
    'LOCKED',
    'EXPIRED',
    'CANCELLED',
    'AWAITING_WORKER_CONFIRMATION',
    'CONFIRMED',
    'DISPUTED',
    'NO_RESPONSE',
  ];
  const hasFilter =
    typeof statusFilter === 'string' && validStatuses.includes(statusFilter as CashPaymentStatus);

  const rows = (
    hasFilter
      ? db
          .prepare(
            `${SELECT_JOINED_TX_SQL} WHERE t.is_demo = ? AND t.status = ? ORDER BY t.created_at DESC LIMIT 200`,
          )
          .all(isDemoInt, statusFilter)
      : db
          .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.is_demo = ? ORDER BY t.created_at DESC LIMIT 200`)
          .all(isDemoInt)
  ) as unknown as JoinedTransactionRow[];

  const counts = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status IN ('PENDING_CASH_HANDOVER', 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION', 'AWAITING_WORKER_CONFIRMATION') THEN 1 ELSE 0 END) AS awaiting,
         SUM(CASE WHEN status IN ('PAYER_CONFIRMED_REVERSIBLE', 'LOCKED', 'CONFIRMED') THEN 1 ELSE 0 END) AS confirmed,
         SUM(CASE WHEN status = 'DISPUTED' THEN 1 ELSE 0 END) AS disputed,
         SUM(CASE WHEN status = 'NO_RESPONSE' THEN 1 ELSE 0 END) AS no_response,
         SUM(CASE WHEN status = 'REVERSED' THEN 1 ELSE 0 END) AS reversed,
         SUM(CASE WHEN status = 'LOCKED' THEN 1 ELSE 0 END) AS locked,
         COALESCE(SUM(amount_inr), 0) AS total_amount
       FROM cash_payment_transactions
       WHERE is_demo = ?`,
    )
    .get(isDemoInt) as {
    total: number;
    awaiting: number | null;
    confirmed: number | null;
    disputed: number | null;
    no_response: number | null;
    reversed: number | null;
    locked: number | null;
    total_amount: number | null;
  };

  return {
    transactions: rows.map((row) => mapJoinedRow(row, nowMs)),
    summary: {
      total: Number(counts.total || 0),
      awaitingConfirmation: Number(counts.awaiting || 0),
      confirmed: Number(counts.confirmed || 0),
      disputed: Number(counts.disputed || 0),
      noResponse: Number(counts.no_response || 0),
      reversed: Number(counts.reversed || 0),
      locked: Number(counts.locked || 0),
      totalAmountInr: Number(counts.total_amount || 0),
    },
  };
}

export function listCashAuditLogsForAdmin(transactionId?: string): CashPaymentAuditLogDTO[] {
  const db = getCashPaymentDb();
  const rows = (
    transactionId
      ? db
          .prepare(
            `SELECT id, transaction_id, worker_id, builder_id, actor_uid, actor_role, event_type, details_json, created_at
             FROM cash_payment_audit_logs
             WHERE transaction_id = ?
             ORDER BY created_at DESC
             LIMIT 100`,
          )
          .all(transactionId)
      : db
          .prepare(
            `SELECT id, transaction_id, worker_id, builder_id, actor_uid, actor_role, event_type, details_json, created_at
             FROM cash_payment_audit_logs
             ORDER BY created_at DESC
             LIMIT 150`,
          )
          .all()
  ) as Array<{
    id: string;
    transaction_id: string | null;
    worker_id: string | null;
    builder_id: string | null;
    actor_uid: string;
    actor_role: string;
    event_type: string;
    details_json: string;
    created_at: string;
  }>;

  return rows.map((r) => {
    let details: Record<string, unknown> = {};
    try {
      details = JSON.parse(r.details_json) as Record<string, unknown>;
    } catch {
      details = {};
    }
    return {
      id: r.id,
      transactionId: r.transaction_id,
      workerId: r.worker_id,
      builderId: r.builder_id,
      actorUid: r.actor_uid,
      actorRole: r.actor_role,
      eventType: r.event_type,
      details,
      createdAt: r.created_at,
    };
  });
}

export function adminUpdateCashDisputeStatus(params: {
  disputeId: string;
  status: CashDisputeStatus;
  resolutionNote?: string;
  adminUid: string;
}):
  | { ok: true; disputeId: string; status: CashDisputeStatus }
  | { ok: false; statusCode: number; error: string } {
  const db = getCashPaymentDb();
  const nowIso = new Date().toISOString();
  const row = db
    .prepare(
      `SELECT id, transaction_id, worker_id, builder_id, status FROM cash_payment_disputes WHERE id = ?`,
    )
    .get(params.disputeId) as
    | { id: string; transaction_id: string; worker_id: string; builder_id: string; status: string }
    | undefined;

  if (!row) {
    return { ok: false, statusCode: 404, error: 'Cash payment dispute was not found.' };
  }

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE cash_payment_disputes
       SET status = ?, resolution_note = ?, updated_at = ?
       WHERE id = ?`,
    ).run(params.status, (params.resolutionNote || '').trim().slice(0, 500) || null, nowIso, row.id);

    appendAuditLog({
      transactionId: row.transaction_id,
      workerId: row.worker_id,
      builderId: row.builder_id,
      actorUid: params.adminUid,
      actorRole: 'admin',
      eventType: 'ADMIN_DISPUTE_UPDATED',
      details: {
        disputeId: row.id,
        previousStatus: row.status,
        newStatus: params.status,
        resolutionNote: (params.resolutionNote || '').trim().slice(0, 500),
      },
      nowIso,
    });
    db.exec('COMMIT');
    return { ok: true, disputeId: row.id, status: params.status };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

// ---------------------------------------------------------------------------
// PAYER-SIDE TWO-HOUR CASH PAYMENT WELFARE CHECK (SEPARATE FROM 6-DIGIT CODE)
// Never alters payment status, original payment timestamp, payment reference,
// wage amount, or worker-side flow. Never sends real SMS.
// ---------------------------------------------------------------------------

export function simulateCashWelfareCheckTwoHours(params: {
  transactionId: string;
  payerId: string;
  payerRole?: CashPaymentPayerRole;
  isDemo: boolean;
  nowMs?: number;
}):
  | { ok: true; message: string; transaction: CashPaymentTransactionDTO }
  | { ok: false; statusCode: number; codeError: string; error: string } {
  if (!params.isDemo) {
    return {
      ok: false,
      statusCode: 403,
      codeError: 'DEMO_MODE_REQUIRED',
      error: 'Demo two-hour timer simulation is only available in demo mode.',
    };
  }

  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(params.transactionId) as JoinedTransactionRow | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 404,
        codeError: 'TRANSACTION_NOT_FOUND',
        error: 'Cash payment transaction was not found.',
      };
    }

    if (row.builder_id !== params.payerId) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'ACCESS_DENIED',
        error: 'Only the Builder or Contractor who initiated this cash payment may manage its welfare check.',
      };
    }

    if (!row.is_demo) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'DEMO_ISOLATION_MISMATCH',
        error: 'Demo timer simulation cannot be executed on a non-demo transaction.',
      };
    }

    // Strictly preserve original initiated_at, created_at, transaction_reference, amount_inr, and status.
    // Never automatically raise a flag or mark payment completed.
    if (!row.welfare_demo_simulated) {
      const nextWelfareStatus: CashWelfareCheckStatus = row.welfare_flag_raised
        ? 'FLAG_RAISED'
        : 'NOTIFICATION_READY';
      db.prepare(
        `UPDATE cash_payment_transactions
         SET welfare_demo_simulated = 1,
             welfare_demo_simulated_at = ?,
             welfare_check_status = ?,
             welfare_notification_displayed_at = COALESCE(welfare_notification_displayed_at, ?),
             updated_at = ?
         WHERE id = ?`,
      ).run(nowIso, nextWelfareStatus, nowIso, nowIso, row.id);

      appendAuditLog({
        transactionId: row.id,
        workerId: row.worker_id,
        builderId: row.builder_id,
        actorUid: params.payerId,
        actorRole: params.payerRole || row.payer_role || 'builder',
        eventType: 'WELFARE_CHECK_DEMO_SIMULATED_2H',
        details: {
          transactionReference: row.transaction_reference,
          originalInitiatedAt: row.initiated_at,
          demoSimulatedAt: nowIso,
          paymentStatusUnchanged: row.status,
          realSmsSent: false,
        },
        nowIso,
      });
    }

    const updated = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(row.id) as unknown as JoinedTransactionRow;
    db.exec('COMMIT');

    return {
      ok: true,
      message: 'Demo timer advanced by 2 hours. Simulated welfare-check SMS is now visible (no actual SMS sent).',
      transaction: mapJoinedRow(updated, nowMs),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

export function markCashWelfareNotificationDisplayed(params: {
  transactionId: string;
  payerId: string;
  isDemo?: boolean;
  nowMs?: number;
}):
  | { ok: true; transaction: CashPaymentTransactionDTO }
  | { ok: false; statusCode: number; codeError: string; error: string } {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(params.transactionId) as JoinedTransactionRow | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 404,
        codeError: 'TRANSACTION_NOT_FOUND',
        error: 'Cash payment transaction was not found.',
      };
    }

    if (row.builder_id !== params.payerId) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'ACCESS_DENIED',
        error: 'Unauthorized payer access to cash payment welfare check.',
      };
    }

    if (typeof params.isDemo === 'boolean' && Boolean(row.is_demo) !== params.isDemo) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'DEMO_ISOLATION_MISMATCH',
        error: 'Demo and production cash transactions are isolated.',
      };
    }

    const mapped = mapJoinedRow(row, nowMs);
    if (mapped.welfareCheck.isNotificationReady && !row.welfare_notification_displayed_at) {
      const nextStatus: CashWelfareCheckStatus = row.welfare_flag_raised
        ? 'FLAG_RAISED'
        : 'NOTIFICATION_READY';
      db.prepare(
        `UPDATE cash_payment_transactions
         SET welfare_notification_displayed_at = ?,
             welfare_check_status = ?,
             updated_at = ?
         WHERE id = ?`,
      ).run(nowIso, nextStatus, nowIso, row.id);
    }

    const updated = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(row.id) as unknown as JoinedTransactionRow;
    db.exec('COMMIT');

    return { ok: true, transaction: mapJoinedRow(updated, nowMs) };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

export interface RaisedWelfareFlagPayload {
  flagId: string;
  paymentId: string;
  paymentReference: string;
  workerId: string;
  workerName: string;
  payerId: string;
  payerName: string;
  payerRole: CashPaymentPayerRole;
  siteId: string;
  siteName: string;
  amountInr: number;
  originalPaymentTimestamp: string;
  flagCreatedAt: string;
  flagSource: 'TWO_HOUR_WELFARE_CHECK';
  flagStatus: 'PAYMENT_CONCERN_RAISED';
  requiresHumanReview: true;
  demoSimulated: boolean;
}

/**
 * Idempotent payer-side action to raise a welfare-check payment concern/flag after 2 hours
 * (or after demo simulation). Never duplicates flags, never modifies payment status,
 * original timestamp, payment reference, or wage amount.
 */
export function raiseCashWelfarePaymentFlag(params: {
  transactionId: string;
  payerId: string;
  payerRole?: CashPaymentPayerRole;
  isDemo?: boolean;
  nowMs?: number;
}):
  | {
      ok: true;
      idempotentReplay: boolean;
      message: string;
      flag: RaisedWelfareFlagPayload;
      transaction: CashPaymentTransactionDTO;
    }
  | { ok: false; statusCode: number; codeError: string; error: string } {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const row = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(params.transactionId) as JoinedTransactionRow | undefined;

    if (!row) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 404,
        codeError: 'TRANSACTION_NOT_FOUND',
        error: 'Cash payment transaction was not found.',
      };
    }

    if (row.builder_id !== params.payerId) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'ACCESS_DENIED',
        error: 'Only the authorised Builder or Contractor managing this cash payment may raise a flag.',
      };
    }

    if (typeof params.isDemo === 'boolean' && Boolean(row.is_demo) !== params.isDemo) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 403,
        codeError: 'DEMO_ISOLATION_MISMATCH',
        error: 'Demo and production cash transactions are strictly isolated.',
      };
    }

    const currentMapped = mapJoinedRow(row, nowMs);

    // Idempotent replay: repeated clicks MUST NOT create duplicate flags or audit entries
    if (row.welfare_flag_raised && row.welfare_flag_id) {
      db.exec('COMMIT');
      return {
        ok: true,
        idempotentReplay: true,
        message: 'Payment concern successfully recorded. Agnes AI review has been requested.',
        flag: {
          flagId: row.welfare_flag_id,
          paymentId: row.id,
          paymentReference: row.transaction_reference,
          workerId: row.worker_id,
          workerName: row.worker_name,
          payerId: row.builder_id,
          payerName: row.builder_name,
          payerRole: row.payer_role === 'contractor' ? 'contractor' : 'builder',
          siteId: row.site_id,
          siteName: row.site_name,
          amountInr: Number(row.amount_inr),
          originalPaymentTimestamp: row.initiated_at,
          flagCreatedAt: row.welfare_flag_raised_at || nowIso,
          flagSource: 'TWO_HOUR_WELFARE_CHECK',
          flagStatus: 'PAYMENT_CONCERN_RAISED',
          requiresHumanReview: true,
          demoSimulated: Boolean(row.welfare_demo_simulated),
        },
        transaction: currentMapped,
      };
    }

    if (!currentMapped.welfareCheck.isNotificationReady) {
      db.exec('ROLLBACK');
      return {
        ok: false,
        statusCode: 409,
        codeError: 'WELFARE_CHECK_NOT_DUE',
        error:
          'The two-hour payment welfare check window has not elapsed yet for this cash payment.',
      };
    }

    const flagId = `wflag_${row.id}`;
    const actorRole: CashPaymentPayerRole = params.payerRole || row.payer_role || 'builder';

    // Persist flag metadata ONLY; strictly preserve payment status, initiated_at, reference, and amount
    const upd = db
      .prepare(
        `UPDATE cash_payment_transactions
         SET welfare_check_status = 'FLAG_RAISED',
             welfare_notification_displayed_at = COALESCE(welfare_notification_displayed_at, ?),
             welfare_flag_raised = 1,
             welfare_flag_raised_at = ?,
             welfare_flag_status = 'PAYMENT_CONCERN_RAISED',
             welfare_flag_id = ?,
             welfare_flag_source = 'TWO_HOUR_WELFARE_CHECK',
             welfare_flag_agnes_review_status = 'PENDING',
             welfare_flag_requires_human_review = 1,
             updated_at = ?
         WHERE id = ? AND welfare_flag_raised = 0`,
      )
      .run(nowIso, nowIso, flagId, nowIso, row.id);

    if (upd.changes !== 1) {
      const racedRow = db
        .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
        .get(row.id) as unknown as JoinedTransactionRow;
      db.exec('COMMIT');
      return {
        ok: true,
        idempotentReplay: true,
        message: 'Payment concern successfully recorded. Agnes AI review has been requested.',
        flag: {
          flagId: racedRow.welfare_flag_id || flagId,
          paymentId: racedRow.id,
          paymentReference: racedRow.transaction_reference,
          workerId: racedRow.worker_id,
          workerName: racedRow.worker_name,
          payerId: racedRow.builder_id,
          payerName: racedRow.builder_name,
          payerRole: racedRow.payer_role === 'contractor' ? 'contractor' : 'builder',
          siteId: racedRow.site_id,
          siteName: racedRow.site_name,
          amountInr: Number(racedRow.amount_inr),
          originalPaymentTimestamp: racedRow.initiated_at,
          flagCreatedAt: racedRow.welfare_flag_raised_at || nowIso,
          flagSource: 'TWO_HOUR_WELFARE_CHECK',
          flagStatus: 'PAYMENT_CONCERN_RAISED',
          requiresHumanReview: true,
          demoSimulated: Boolean(racedRow.welfare_demo_simulated),
        },
        transaction: mapJoinedRow(racedRow, nowMs),
      };
    }

    appendAuditLog({
      transactionId: row.id,
      workerId: row.worker_id,
      builderId: row.builder_id,
      actorUid: params.payerId,
      actorRole,
      eventType: 'WELFARE_CHECK_PAYMENT_FLAG_RAISED',
      details: {
        flagId,
        paymentId: row.id,
        paymentReference: row.transaction_reference,
        workerId: row.worker_id,
        workerName: row.worker_name,
        payerId: row.builder_id,
        payerRole: actorRole,
        siteId: row.site_id,
        siteName: row.site_name,
        amountInr: Number(row.amount_inr),
        originalPaymentTimestamp: row.initiated_at,
        flagCreatedAt: nowIso,
        flagSource: 'TWO_HOUR_WELFARE_CHECK',
        flagStatus: 'PAYMENT_CONCERN_RAISED',
        requiresHumanReview: true,
        demoSimulated: Boolean(row.welfare_demo_simulated),
        paymentStatusUnchanged: row.status,
      },
      nowIso,
    });

    const updated = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(row.id) as unknown as JoinedTransactionRow;
    db.exec('COMMIT');

    return {
      ok: true,
      idempotentReplay: false,
      message: 'Payment concern successfully recorded. Agnes AI review has been requested.',
      flag: {
        flagId,
        paymentId: row.id,
        paymentReference: row.transaction_reference,
        workerId: row.worker_id,
        workerName: row.worker_name,
        payerId: row.builder_id,
        payerName: row.builder_name,
        payerRole: actorRole,
        siteId: row.site_id,
        siteName: row.site_name,
        amountInr: Number(row.amount_inr),
        originalPaymentTimestamp: row.initiated_at,
        flagCreatedAt: nowIso,
        flagSource: 'TWO_HOUR_WELFARE_CHECK',
        flagStatus: 'PAYMENT_CONCERN_RAISED',
        requiresHumanReview: true,
        demoSimulated: Boolean(row.welfare_demo_simulated),
      },
      transaction: mapJoinedRow(updated, nowMs),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

/**
 * Attaches Agnes AI's neutral advisory review (or pending/unavailable state) to a raised welfare flag.
 * Strictly never changes payment status, amounts, or timestamps, and always preserves requiresHumanReview = 1.
 */
export function attachAgnesReviewToWelfareFlag(params: {
  transactionId: string;
  reviewStatus: CashWelfareAgnesReviewStatus;
  summary?: string | null;
  recommendation?: string | null;
  nowMs?: number;
}): CashPaymentTransactionDTO | null {
  const db = getCashPaymentDb();
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db
      .prepare(
        `SELECT id, transaction_reference, worker_id, builder_id, welfare_flag_id
         FROM cash_payment_transactions
         WHERE id = ? AND welfare_flag_raised = 1`,
      )
      .get(params.transactionId) as
      | {
          id: string;
          transaction_reference: string;
          worker_id: string;
          builder_id: string;
          welfare_flag_id: string | null;
        }
      | undefined;

    if (!existing) {
      db.exec('ROLLBACK');
      return null;
    }

    const cleanSummary =
      typeof params.summary === 'string' && params.summary.trim()
        ? params.summary.trim().slice(0, 1500)
        : null;
    const cleanRecommendation =
      typeof params.recommendation === 'string' && params.recommendation.trim()
        ? params.recommendation.trim().slice(0, 1000)
        : null;

    db.prepare(
      `UPDATE cash_payment_transactions
       SET welfare_flag_agnes_review_status = ?,
           welfare_flag_agnes_summary = COALESCE(?, welfare_flag_agnes_summary),
           welfare_flag_agnes_recommendation = COALESCE(?, welfare_flag_agnes_recommendation),
           welfare_flag_requires_human_review = 1,
           updated_at = ?
       WHERE id = ? AND welfare_flag_raised = 1`,
    ).run(params.reviewStatus, cleanSummary, cleanRecommendation, nowIso, existing.id);

    appendAuditLog({
      transactionId: existing.id,
      workerId: existing.worker_id,
      builderId: existing.builder_id,
      actorUid: 'agnes_ai_reviewer',
      actorRole: 'agnes',
      eventType:
        params.reviewStatus === 'COMPLETED'
          ? 'WELFARE_CHECK_AGNES_REVIEW_COMPLETED'
          : 'WELFARE_CHECK_AGNES_REVIEW_PENDING',
      details: {
        flagId: existing.welfare_flag_id,
        transactionReference: existing.transaction_reference,
        reviewStatus: params.reviewStatus,
        requiresHumanReview: true,
      },
      nowIso,
    });

    const updated = db
      .prepare(`${SELECT_JOINED_TX_SQL} WHERE t.id = ?`)
      .get(existing.id) as unknown as JoinedTransactionRow;
    db.exec('COMMIT');

    return mapJoinedRow(updated, nowMs);
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    throw err;
  }
}

let schedulerTimer: NodeJS.Timeout | null = null;
let schedulerRunning = false;

export function startCashPaymentScheduler(intervalMs: number = 15_000): void {
  if (schedulerTimer) return;
  openCashPaymentDb();
  schedulerTimer = setInterval(async () => {
    if (schedulerRunning) return;
    schedulerRunning = true;
    try {
      await processDueCashPaymentJobs();
    } catch (err) {
      console.error(
        '[CashPaymentScheduler] Error processing scheduled SMS/deadlines:',
        err instanceof Error ? err.message : 'Unknown error',
      );
    } finally {
      schedulerRunning = false;
    }
  }, intervalMs);
  schedulerTimer.unref?.();
}

export function stopCashPaymentScheduler(): void {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

export function _resetCashPaymentServiceForTests(dbPath: string = ':memory:'): void {
  verifyRateBuckets.clear();
  openCashPaymentDb(dbPath);
  const db = getCashPaymentDb();
  db.exec(`
    DELETE FROM cash_payment_audit_logs;
    DELETE FROM cash_payment_disputes;
    DELETE FROM cash_payment_notifications;
    DELETE FROM cash_payment_transactions;
    DELETE FROM worker_cash_otps;
  `);
}
