-- Brithak Bandhu Worker-Generated 6-Digit Cash Confirmation Upgrade (Migration 002)
-- Adds transaction-bound worker confirmation codes, Builder + Contractor payer_role,
-- demo/production isolation (is_demo), and request-first statuses (AWAITING_WORKER_CODE,
-- CONFIRMED, EXPIRED, CANCELLED) while preserving all existing Migration 001 rows.

PRAGMA foreign_keys = OFF;

-- 1. Upgrade worker_cash_otps to support transaction-bound 6-digit codes and demo isolation
CREATE TABLE IF NOT EXISTS worker_cash_otps_v2 (
  id TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL,
  worker_name TEXT NOT NULL,
  transaction_id TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  hashed_otp TEXT NOT NULL,
  salt TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'CONSUMED', 'EXPIRED', 'SUPERSEDED', 'LOCKED')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT
);

INSERT INTO worker_cash_otps_v2 (
  id, worker_id, worker_name, transaction_id, is_demo, hashed_otp, salt, status, attempt_count, created_at, expires_at, consumed_at
)
SELECT
  id, worker_id, worker_name, NULL, 0, hashed_otp, salt, status, attempt_count, created_at, expires_at, consumed_at
FROM worker_cash_otps;

DROP TABLE worker_cash_otps;
ALTER TABLE worker_cash_otps_v2 RENAME TO worker_cash_otps;

CREATE INDEX IF NOT EXISTS idx_worker_cash_otps_worker_status
  ON worker_cash_otps (worker_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_worker_cash_otps_tx_worker
  ON worker_cash_otps (transaction_id, worker_id, status, created_at DESC);

-- 2. Upgrade cash_payment_transactions to support Builder + Contractor payers,
--    nullable otp_id prior to verification, extended statuses, and demo isolation.
CREATE TABLE IF NOT EXISTS cash_payment_transactions_v2 (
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
      'PENDING',
      'AWAITING_WORKER_CODE',
      'CODE_VERIFIED',
      'AWAITING_WORKER_CONFIRMATION',
      'CONFIRMED',
      'DISPUTED',
      'NO_RESPONSE',
      'EXPIRED',
      'CANCELLED'
    )
  ),
  otp_id TEXT,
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

INSERT INTO cash_payment_transactions_v2 (
  id, transaction_reference, idempotency_key,
  builder_id, builder_name, payer_role, is_demo,
  worker_id, worker_name, worker_phone_e164,
  site_id, site_name, amount_inr, payment_method, status, otp_id,
  initiated_at, scheduled_confirmation_at, response_deadline_at,
  worker_confirmed_at, worker_response, dispute_reason, dispute_id,
  created_at, updated_at
)
SELECT
  id, transaction_reference, idempotency_key,
  builder_id, builder_name, 'builder', 0,
  worker_id, worker_name, worker_phone_e164,
  site_id, site_name, amount_inr, payment_method, status, otp_id,
  initiated_at, scheduled_confirmation_at, response_deadline_at,
  worker_confirmed_at, worker_response, dispute_reason, dispute_id,
  created_at, updated_at
FROM cash_payment_transactions;

DROP TABLE cash_payment_transactions;
ALTER TABLE cash_payment_transactions_v2 RENAME TO cash_payment_transactions;

CREATE UNIQUE INDEX IF NOT EXISTS idx_cash_tx_builder_idempotency
  ON cash_payment_transactions (builder_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_cash_tx_builder ON cash_payment_transactions (builder_id, is_demo, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cash_tx_worker ON cash_payment_transactions (worker_id, is_demo, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cash_tx_status_deadline ON cash_payment_transactions (status, response_deadline_at);

PRAGMA foreign_keys = ON;
