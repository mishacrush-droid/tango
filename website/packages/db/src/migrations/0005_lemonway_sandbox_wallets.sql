-- 0005_lemonway_sandbox_wallets.sql
-- Additive columns for Lemonway REST API v2 Sandbox segregated wallets,
-- hosted onboarding & masked payout IBAN tracking, Virtual IBAN wire instructions,
-- 2-leg P2P platform commission tracking, and 1:1 Conformance Emulator persistence.

ALTER TABLE sequestres
  ADD COLUMN IF NOT EXISTS escrow_wallet_id TEXT;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS psp_onboarding_id TEXT;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS psp_onboarding_url TEXT;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS psp_payout_iban_id TEXT;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS psp_payout_iban_masked TEXT;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS psp_payout_iban_status INTEGER;

ALTER TABLE payment_intents
  ADD COLUMN IF NOT EXISTS gross_charge_cents BIGINT;

ALTER TABLE payment_intents
  ADD COLUMN IF NOT EXISTS bank_transfer_instructions_json JSONB;

ALTER TABLE psp_instructions
  ADD COLUMN IF NOT EXISTS secondary_provider_reference TEXT;

ALTER TABLE psp_instructions
  ADD COLUMN IF NOT EXISTS platform_fee_ttc_cents BIGINT NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS lemonway_emulator_records (
  record_key TEXT PRIMARY KEY,
  record_kind TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lemonway_emulator_records_kind
  ON lemonway_emulator_records(record_kind);
