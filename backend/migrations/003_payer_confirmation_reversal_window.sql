-- Brithak Bandhu Cash Payment Lifecycle & Two-Hour Reversal Window (Migration 003)
-- Enforces the canonical cash-payment state machine:
--   PENDING_CASH_HANDOVER -> CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION -> PAYER_CONFIRMED_REVERSIBLE -> LOCKED
--   Alternative branch: PAYER_CONFIRMED_REVERSIBLE -> REVERSED
-- Stores server-authoritative code_verified_at, payer_confirmed_at, reversal_deadline_at,
-- reversed_at, reversal_reason, and locked_at timestamps while preserving all existing records.

PRAGMA foreign_keys = OFF;

CREATE TABLE IF NOT EXISTS cash_payment_transactions_v3 (
  id TEXT PRIMARY KEY,
  transaction_reference TEXT NOT NULL UNIQUE,
  idempotency_key TEXT,
  builder_id TEXT NOT NULL,
  builder_name TEXT NOT NULL,
  payer_role TEXT NOT NULL DEFAULT 'builder' CHECK (payer_role IN ('builder', 'contractor')),
  is_demo INTEGER NOT NULL DEFAULT 0,
  worker_id TEXT NOT NULL,
  worker_name TEXT NOT NULL,
  worker_phone_e164 TEXT NOT NULL DEFAULT '',
  site_id TEXT NOT NULL,
  site_name TEXT NOT NULL,
  amount_inr REAL NOT NULL CHECK (amount_inr > 0),
  payment_method TEXT NOT NULL DEFAULT 'CASH' CHECK (payment_method = 'CASH'),
  status TEXT NOT NULL CHECK (
    status IN (
      'PENDING_CASH_HANDOVER',
      'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION',
      'PAYER_CONFIRMED_REVERSIBLE',
      'REVERSED',
      'LOCKED',
      'EXPIRED',
      'CANCELLED',
      -- Legacy Stage-2 SMS confirmation statuses preserved for backwards compatibility
      'AWAITING_WORKER_CONFIRMATION',
      'CONFIRMED',
      'DISPUTED',
      'NO_RESPONSE'
    )
  ),
  otp_id TEXT,
  code_verified_at TEXT,
  payer_confirmed_at TEXT,
  reversal_deadline_at TEXT,
  reversed_at TEXT,
  reversal_reason TEXT,
  locked_at TEXT,
  initiated_at TEXT NOT NULL,
  scheduled_confirmation_at TEXT NOT NULL,
  response_deadline_at TEXT NOT NULL,
  worker_confirmed_at TEXT,
  worker_response TEXT CHECK (worker_response IS NULL OR worker_response IN ('RECEIVED', 'NOT_RECEIVED')),
  dispute_reason TEXT,
  dispute_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (otp_id) REFERENCES worker_cash_otps(id)
);

INSERT INTO cash_payment_transactions_v3 (
  id, transaction_reference, idempotency_key,
  builder_id, builder_name, payer_role, is_demo,
  worker_id, worker_name, worker_phone_e164,
  site_id, site_name, amount_inr, payment_method, status, otp_id,
  code_verified_at, payer_confirmed_at, reversal_deadline_at, reversed_at, reversal_reason, locked_at,
  initiated_at, scheduled_confirmation_at, response_deadline_at,
  worker_confirmed_at, worker_response, dispute_reason, dispute_id,
  created_at, updated_at
)
SELECT
  id, transaction_reference, idempotency_key,
  builder_id, builder_name, payer_role, is_demo,
  worker_id, worker_name, worker_phone_e164,
  site_id, site_name, amount_inr, payment_method,
  CASE
    WHEN status IN ('PENDING', 'AWAITING_WORKER_CODE') THEN 'PENDING_CASH_HANDOVER'
    WHEN status = 'CODE_VERIFIED' THEN 'CODE_VERIFIED_AWAITING_PAYER_CONFIRMATION'
    ELSE status
  END,
  otp_id,
  NULL, NULL, NULL, NULL, NULL, NULL,
  initiated_at, scheduled_confirmation_at, response_deadline_at,
  worker_confirmed_at, worker_response, dispute_reason, dispute_id,
  created_at, updated_at
FROM cash_payment_transactions;

DROP TABLE cash_payment_transactions;
ALTER TABLE cash_payment_transactions_v3 RENAME TO cash_payment_transactions;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_tx_builder_idempotency
  ON cash_payment_transactions (builder_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cash_tx_builder
  ON cash_payment_transactions (builder_id, is_demo, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cash_tx_worker
  ON cash_payment_transactions (worker_id, is_demo, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cash_tx_status_deadline
  ON cash_payment_transactions (status, response_deadline_at);

CREATE INDEX IF NOT EXISTS idx_cash_tx_reversal_deadline
  ON cash_payment_transactions (status, reversal_deadline_at);

PRAGMA foreign_keys = ON;
