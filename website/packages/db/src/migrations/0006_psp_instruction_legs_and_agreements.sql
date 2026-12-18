-- 0006_psp_instruction_legs_and_agreements.sql
-- Additive schema for:
--   1. Per-leg idempotent PSP release/refund saga persistence (Lemonway 3-leg P2P/SC/Money-Out & PSP fee recovery)
--   2. French B2B legal/tax/e-invoicing mentions (SIREN, TVA art. 293 B, operation_category PS, Lemonway CGU acceptance)
--   3. Milestone execution monitoring (structured criteria, review window, revision cap, delivery manifest SHA-256)
--   4. Multi-stage dispute negotiation & persisted transactional email suppression/receipt tables (Wave 2 substrate)

CREATE TABLE IF NOT EXISTS psp_instruction_legs (
  id TEXT PRIMARY KEY,
  instruction_id TEXT NOT NULL REFERENCES psp_instructions(id) ON DELETE CASCADE,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  leg_kind TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  amount_cents BIGINT NOT NULL CHECK (amount_cents >= 0),
  source_account_id TEXT,
  destination_account_id TEXT,
  provider_leg_ref TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  failure_message TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (instruction_id, leg_kind)
);

CREATE INDEX IF NOT EXISTS idx_psp_instruction_legs_sequestre_status
  ON psp_instruction_legs(sequestre_id, status);

CREATE INDEX IF NOT EXISTS idx_psp_instruction_legs_provider_ref
  ON psp_instruction_legs(provider_leg_ref);

-- Additive French B2B legal/tax & Lemonway onboarding/CGU columns on users
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS legal_form TEXT NOT NULL DEFAULT 'SOCIETE';

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS vat_number TEXT;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS vat_exempt_293b BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS vat_on_debits BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS rcs_city TEXT;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS share_capital_cents BIGINT CHECK (share_capital_cents IS NULL OR share_capital_cents >= 0);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS lemonway_cgu_version_accepted TEXT;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS lemonway_cgu_accepted_at TIMESTAMP;

-- Additive 2026 French e-invoicing & B2B attestation columns on clients
ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS siren TEXT;

ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS vat_number TEXT;

ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS billing_address TEXT;

ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS delivery_address TEXT;

ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS b2b_attested_at TIMESTAMP;

ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS lemonway_cgu_version_accepted TEXT;

ALTER TABLE clients
  ADD COLUMN IF NOT EXISTS lemonway_cgu_accepted_at TIMESTAMP;

-- Additive template binding & AI opt-out columns on sequestres
ALTER TABLE sequestres
  ADD COLUMN IF NOT EXISTS ai_opt_out BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE sequestres
  ADD COLUMN IF NOT EXISTS contract_template_id TEXT;

ALTER TABLE sequestres
  ADD COLUMN IF NOT EXISTS contract_template_version TEXT;

ALTER TABLE sequestres
  ADD COLUMN IF NOT EXISTS ip_transfer_mode TEXT NOT NULL DEFAULT 'ON_FULL_RELEASE';

-- Additive milestone execution monitoring columns
ALTER TABLE milestones
  ADD COLUMN IF NOT EXISTS criteria_json JSONB;

ALTER TABLE milestones
  ADD COLUMN IF NOT EXISTS review_window_business_days INTEGER NOT NULL DEFAULT 7
  CHECK (review_window_business_days >= 1 AND review_window_business_days <= 30);

ALTER TABLE milestones
  ADD COLUMN IF NOT EXISTS review_deadline_at TIMESTAMP;

ALTER TABLE milestones
  ADD COLUMN IF NOT EXISTS review_extended_at TIMESTAMP;

ALTER TABLE milestones
  ADD COLUMN IF NOT EXISTS max_revision_rounds INTEGER NOT NULL DEFAULT 2
  CHECK (max_revision_rounds >= 0 AND max_revision_rounds <= 10);

ALTER TABLE milestones
  ADD COLUMN IF NOT EXISTS revision_count INTEGER NOT NULL DEFAULT 0
  CHECK (revision_count >= 0);

ALTER TABLE milestones
  ADD COLUMN IF NOT EXISTS delivery_manifest_sha256 TEXT;

-- Additive 2026 French e-invoicing mentions on ordinary_invoices
ALTER TABLE ordinary_invoices
  ADD COLUMN IF NOT EXISTS operation_category TEXT NOT NULL DEFAULT 'PS';

ALTER TABLE ordinary_invoices
  ADD COLUMN IF NOT EXISTS client_siren TEXT;

-- Stage 1/2 dispute negotiation proposals & messages (Wave 2 substrate)
CREATE TABLE IF NOT EXISTS dispute_proposals (
  id TEXT PRIMARY KEY,
  dispute_id TEXT NOT NULL REFERENCES disputes(id) ON DELETE CASCADE,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number >= 1),
  proposed_by_role TEXT NOT NULL,
  proposed_by_label TEXT NOT NULL,
  proposal_kind TEXT NOT NULL,
  release_cents BIGINT NOT NULL DEFAULT 0 CHECK (release_cents >= 0),
  refund_cents BIGINT NOT NULL DEFAULT 0 CHECK (refund_cents >= 0),
  rationale TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  decided_by_role TEXT,
  decided_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dispute_proposals_dispute_status
  ON dispute_proposals(dispute_id, status);

CREATE TABLE IF NOT EXISTS dispute_messages (
  id TEXT PRIMARY KEY,
  dispute_id TEXT NOT NULL REFERENCES disputes(id) ON DELETE CASCADE,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  author_role TEXT NOT NULL,
  author_label TEXT NOT NULL,
  body_text TEXT NOT NULL,
  evidence_keys_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_dispute_messages_dispute_created
  ON dispute_messages(dispute_id, created_at);

-- Persisted transactional email suppression list & delivery receipts (Wave 2 substrate)
CREATE TABLE IF NOT EXISTS email_suppressions (
  email TEXT PRIMARY KEY,
  reason TEXT NOT NULL,
  source_provider TEXT NOT NULL DEFAULT 'unknown',
  suppressed_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS email_receipts (
  id TEXT PRIMARY KEY,
  provider_message_id TEXT UNIQUE,
  sequestre_id TEXT REFERENCES sequestres(id) ON DELETE SET NULL,
  milestone_id TEXT REFERENCES milestones(id) ON DELETE SET NULL,
  recipient_email TEXT NOT NULL,
  category TEXT NOT NULL,
  delivery_state TEXT NOT NULL DEFAULT 'QUEUED',
  suppression_reason TEXT,
  approved_by_user_id TEXT,
  occurred_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_receipts_recipient_category
  ON email_receipts(recipient_email, category);

CREATE INDEX IF NOT EXISTS idx_email_receipts_milestone
  ON email_receipts(milestone_id, category, delivery_state);
