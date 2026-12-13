-- Brithak Bandhu Payer-Side Two-Hour Cash Payment Welfare Check (Migration 004)
-- Strictly additive, backward-compatible migration on the canonical cash_payment_transactions table.
-- Preserves all existing transactions, six-digit handover code records, references, amounts,
-- timestamps, and payment statuses untouched.

ALTER TABLE cash_payment_transactions ADD COLUMN welfare_check_enabled INTEGER NOT NULL DEFAULT 1;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_check_started_at TEXT;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_check_due_at TEXT;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_check_status TEXT NOT NULL DEFAULT 'PENDING';
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_notification_displayed_at TEXT;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_demo_simulated INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_demo_simulated_at TEXT;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_flag_raised INTEGER NOT NULL DEFAULT 0;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_flag_raised_at TEXT;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_flag_status TEXT;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_flag_id TEXT;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_flag_source TEXT;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_flag_agnes_review_status TEXT;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_flag_agnes_summary TEXT;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_flag_agnes_recommendation TEXT;
ALTER TABLE cash_payment_transactions ADD COLUMN welfare_flag_requires_human_review INTEGER NOT NULL DEFAULT 0;

-- Backfill existing records non-destructively so existing payments keep working seamlessly
UPDATE cash_payment_transactions
SET welfare_check_started_at = COALESCE(welfare_check_started_at, initiated_at, created_at),
    welfare_check_due_at = COALESCE(
      welfare_check_due_at,
      strftime('%Y-%m-%dT%H:%M:%fZ', datetime(COALESCE(initiated_at, created_at), '+2 hours'))
    )
WHERE welfare_check_started_at IS NULL OR welfare_check_due_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_cash_tx_welfare_check
  ON cash_payment_transactions (builder_id, welfare_flag_raised, welfare_check_due_at);
