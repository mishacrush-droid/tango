-- Tango Stage 2 Expand Migration (0002_stage2_expand)
-- Non-destructive expand -> backfill -> dual-read/write compatible schema evolution.
-- Preserves all Stage 1 readers/writers and never deletes or reclassifies financial records.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 1. Additive backward-compatible columns on existing Stage 1 tables
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS auth_strength TEXT NOT NULL DEFAULT 'SESSION_ONLY';
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS mfa_verified_at TIMESTAMP;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMP;

ALTER TABLE sequestres ADD COLUMN IF NOT EXISTS environment_mode TEXT NOT NULL DEFAULT 'simulated';
ALTER TABLE sequestres ADD COLUMN IF NOT EXISTS reconciliation_hold BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE sequestres ADD COLUMN IF NOT EXISTS reconciliation_hold_reason TEXT;
ALTER TABLE sequestres ADD COLUMN IF NOT EXISTS kyc_restriction_hold BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE sequestres ADD COLUMN IF NOT EXISTS fee_quote_id TEXT;

ALTER TABLE payments ADD COLUMN IF NOT EXISTS intent_id TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS rail TEXT NOT NULL DEFAULT 'SIMULATED_CARD';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS settled_at TIMESTAMP;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMP;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS late_settlement_exception BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE psp_instructions ADD COLUMN IF NOT EXISTS source_payment_id TEXT;
ALTER TABLE psp_instructions ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
ALTER TABLE psp_instructions ADD COLUMN IF NOT EXISTS request_fingerprint TEXT;

ALTER TABLE ledger_transactions ADD COLUMN IF NOT EXISTS chart_version TEXT NOT NULL DEFAULT 'CHART_V1_STAGE1_MIRROR';
ALTER TABLE ledger_transactions ADD COLUMN IF NOT EXISTS is_live_record BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE webhook_inbox ADD COLUMN IF NOT EXISTS environment_mode TEXT NOT NULL DEFAULT 'simulated';
ALTER TABLE webhook_inbox ADD COLUMN IF NOT EXISTS provider_occurred_at TIMESTAMP;
ALTER TABLE webhook_inbox ADD COLUMN IF NOT EXISTS settlement_value_date TEXT;
ALTER TABLE webhook_inbox ADD COLUMN IF NOT EXISTS quarantine_reason TEXT;

-- 2. Platform Controls, Distributed Rate Limits & Worker Leases
CREATE TABLE IF NOT EXISTS platform_controls (
  id TEXT PRIMARY KEY,
  emergency_stop_active BOOLEAN NOT NULL DEFAULT FALSE,
  emergency_stop_reason TEXT,
  ai_kill_switch_active BOOLEAN NOT NULL DEFAULT FALSE,
  live_cohort_user_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  live_max_per_tx_cents BIGINT NOT NULL DEFAULT 0,
  live_max_aggregate_cents BIGINT NOT NULL DEFAULT 0,
  updated_by_user_id TEXT,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS distributed_rate_limits (
  bucket_key TEXT PRIMARY KEY,
  window_start_ms BIGINT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS worker_leases (
  lease_key TEXT PRIMARY KEY,
  worker_id TEXT NOT NULL,
  fencing_token BIGINT NOT NULL DEFAULT 1,
  heartbeat_at TIMESTAMP NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMP NOT NULL,
  draining BOOLEAN NOT NULL DEFAULT FALSE
);

-- 3. Staff MFA, RBAC, Maker/Checker Dual Control, Privileged Audit & Guest Nonces
CREATE TABLE IF NOT EXISTS staff_role_assignments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  staff_role TEXT NOT NULL,
  granted_by_user_id TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_mfa_credentials (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id TEXT NOT NULL UNIQUE,
  public_key_spki TEXT NOT NULL,
  sign_count BIGINT NOT NULL DEFAULT 0,
  label TEXT NOT NULL,
  revoked_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_recovery_codes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  consumed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS maker_checker_approvals (
  id TEXT PRIMARY KEY,
  action_type TEXT NOT NULL,
  target_entity_type TEXT NOT NULL,
  target_entity_id TEXT NOT NULL,
  amount_cents BIGINT NOT NULL DEFAULT 0,
  payload_json JSONB NOT NULL,
  maker_user_id TEXT NOT NULL,
  maker_reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_CHECKER',
  checker_user_id TEXT,
  checker_reason TEXT,
  decided_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS privileged_audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT NOT NULL,
  staff_roles_json JSONB NOT NULL,
  auth_strength TEXT NOT NULL,
  action_kind TEXT NOT NULL,
  access_category TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  break_glass BOOLEAN NOT NULL DEFAULT FALSE,
  justification TEXT NOT NULL,
  metadata_json JSONB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_guest_sessions (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  access_token_id TEXT NOT NULL REFERENCES client_access_tokens(id) ON DELETE CASCADE,
  session_token_hash TEXT NOT NULL UNIQUE,
  rotated_from_id TEXT,
  expires_at TIMESTAMP NOT NULL,
  revoked_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hosted_return_nonces (
  nonce TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  intent_id TEXT NOT NULL,
  guest_session_id TEXT,
  status TEXT NOT NULL DEFAULT 'ISSUED',
  expires_at TIMESTAMP NOT NULL,
  consumed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 4. Evidence Storage Quarantine & DSR Legal-Hold Workflow
CREATE TABLE IF NOT EXISTS stored_evidence_objects (
  storage_key TEXT PRIMARY KEY,
  sequestre_id TEXT,
  uploaded_by_actor_id TEXT NOT NULL,
  namespace TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL,
  expected_sha256 TEXT NOT NULL,
  etag_version TEXT NOT NULL,
  quarantine_status TEXT NOT NULL DEFAULT 'UPLOADED',
  scanner_verdict TEXT NOT NULL DEFAULT 'PENDING',
  legal_hold BOOLEAN NOT NULL DEFAULT FALSE,
  legal_hold_reason TEXT,
  deleted_at TIMESTAMP,
  scanned_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS dsr_deletion_requests (
  id TEXT PRIMARY KEY,
  subject_user_id TEXT,
  subject_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'QUEUED',
  retained_legal_hold_keys_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  purged_keys_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  completed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 5. Provider-Neutral Intents, Reservations, Attempts, KYC & Webhook Rejections
CREATE TABLE IF NOT EXISTS payment_intents (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  agreement_version INTEGER NOT NULL,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  request_fingerprint TEXT NOT NULL,
  rail TEXT NOT NULL,
  amount_cents BIGINT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  fee_quote_id TEXT,
  status TEXT NOT NULL DEFAULT 'DISPATCH_PENDING',
  hosted_redirect_url TEXT,
  return_nonce TEXT,
  environment_mode TEXT NOT NULL DEFAULT 'simulated',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS funding_reservations (
  id TEXT PRIMARY KEY,
  intent_id TEXT NOT NULL REFERENCES payment_intents(id) ON DELETE CASCADE,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
  reserved_cents BIGINT NOT NULL,
  status TEXT NOT NULL DEFAULT 'RESERVED',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS provider_attempts (
  id TEXT PRIMARY KEY,
  intent_id TEXT,
  instruction_id TEXT,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  request_fingerprint TEXT NOT NULL,
  provider_reference TEXT,
  dispatch_status TEXT NOT NULL DEFAULT 'DISPATCH_PENDING',
  failure_classification TEXT NOT NULL DEFAULT 'NONE',
  failure_message TEXT,
  looked_up_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kyc_verifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider_name TEXT NOT NULL,
  provider_account_id TEXT NOT NULL,
  verification_session_id TEXT,
  status TEXT NOT NULL DEFAULT 'NOT_STARTED',
  requirements_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  reason_codes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  can_accept_funding BOOLEAN NOT NULL DEFAULT FALSE,
  can_receive_payout BOOLEAN NOT NULL DEFAULT FALSE,
  legal_hold BOOLEAN NOT NULL DEFAULT TRUE,
  verified_at TIMESTAMP,
  expires_at TIMESTAMP,
  last_checked_at TIMESTAMP NOT NULL DEFAULT NOW(),
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS webhook_rejections (
  id TEXT PRIMARY KEY,
  claimed_event_id TEXT,
  rejection_reason TEXT NOT NULL,
  payload_sha256 TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 6. Immutable Fee Quotes, Reconciliation Engine, Ordinary Invoices & Worker AI Jobs
CREATE TABLE IF NOT EXISTS fee_quotes (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  agreement_version INTEGER NOT NULL,
  rate_card_version TEXT NOT NULL,
  relationship_tier TEXT NOT NULL,
  tier_evidence_summary TEXT NOT NULL,
  fee_bearer TEXT NOT NULL,
  principal_base_cents BIGINT NOT NULL,
  fee_ht_cents BIGINT NOT NULL,
  vat_rate_bps INTEGER NOT NULL,
  vat_cents BIGINT NOT NULL,
  fee_ttc_cents BIGINT NOT NULL,
  client_share_ttc_cents BIGINT NOT NULL,
  freelancer_share_ttc_cents BIGINT NOT NULL,
  gross_charge_cents BIGINT NOT NULL,
  net_settlement_cents BIGINT NOT NULL,
  fee_collection_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reconciliation_reports (
  id TEXT PRIMARY KEY,
  source_provider TEXT NOT NULL,
  period_start_iso TEXT NOT NULL,
  period_end_iso TEXT NOT NULL,
  report_sha256 TEXT NOT NULL UNIQUE,
  lines_json JSONB NOT NULL,
  imported_by_user_id TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reconciliation_runs (
  id TEXT PRIMARY KEY,
  report_id TEXT NOT NULL REFERENCES reconciliation_reports(id) ON DELETE RESTRICT,
  matched_count INTEGER NOT NULL,
  exception_count INTEGER NOT NULL,
  status TEXT NOT NULL,
  executed_by_user_id TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reconciliation_matches (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES reconciliation_runs(id) ON DELETE CASCADE,
  match_key TEXT NOT NULL,
  provider_reference TEXT NOT NULL,
  sequestre_id TEXT NOT NULL,
  movement_type TEXT NOT NULL,
  matched_amount_cents BIGINT NOT NULL,
  internal_transaction_id TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reconciliation_exceptions (
  id TEXT PRIMARY KEY,
  run_id TEXT,
  sequestre_id TEXT,
  exception_code TEXT NOT NULL,
  matching_key TEXT NOT NULL,
  provider_reference TEXT NOT NULL,
  expected_amount_cents BIGINT NOT NULL,
  actual_amount_cents BIGINT NOT NULL,
  variance_cents BIGINT NOT NULL,
  severity TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  owner_role TEXT NOT NULL DEFAULT 'FINANCE_OPERATOR',
  summary TEXT NOT NULL,
  compensating_transaction_id TEXT,
  resolved_by_user_id TEXT,
  resolved_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ordinary_invoices (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE RESTRICT,
  freelancer_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  document_kind TEXT NOT NULL,
  document_number TEXT NOT NULL UNIQUE,
  reverses_invoice_id TEXT,
  is_draft BOOLEAN NOT NULL DEFAULT TRUE,
  amount_ht_cents BIGINT NOT NULL,
  vat_cents BIGINT NOT NULL,
  amount_ttc_cents BIGINT NOT NULL,
  party_tax_snapshot_json JSONB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_jobs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sequestre_id TEXT REFERENCES sequestres(id) ON DELETE CASCADE,
  job_kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'QUEUED',
  lease_worker_id TEXT,
  fencing_token BIGINT NOT NULL DEFAULT 0,
  lease_expires_at TIMESTAMP,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  next_attempt_at TIMESTAMP NOT NULL DEFAULT NOW(),
  input_hash TEXT NOT NULL,
  sanitized_input_json JSONB NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  cost_euro_cents INTEGER NOT NULL DEFAULT 0,
  output_json JSONB,
  human_decision TEXT,
  edited_output_json JSONB,
  sampled_for_weekly_review BOOLEAN NOT NULL DEFAULT FALSE,
  weekly_review_verdict TEXT,
  last_error TEXT,
  completed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- 7. Financial Immutability Triggers (Forbid UPDATE on ledger/fee_quotes; forbid DELETE on live ledger records)
CREATE OR REPLACE FUNCTION prevent_financial_record_mutation_fn()
RETURNS TRIGGER AS $$
DECLARE
  old_json JSONB;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'Immutable financial record in % cannot be updated; post a compensating journal instead.', TG_TABLE_NAME;
  END IF;
  IF TG_OP = 'DELETE' THEN
    old_json := to_jsonb(OLD);
    IF TG_TABLE_NAME = 'ledger_transactions' AND COALESCE((old_json->>'is_live_record')::boolean, FALSE) = TRUE THEN
      RAISE EXCEPTION 'Live ledger_transactions record (%) cannot be deleted.', old_json->>'id';
    END IF;
    IF TG_TABLE_NAME = 'fee_quotes' AND COALESCE((old_json->>'fee_collection_enabled')::boolean, FALSE) = TRUE THEN
      RAISE EXCEPTION 'Live fee_quotes record (%) cannot be deleted.', old_json->>'id';
    END IF;
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_ledger_transactions ON ledger_transactions;
CREATE TRIGGER trg_immutable_ledger_transactions
  BEFORE UPDATE OR DELETE ON ledger_transactions
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_record_mutation_fn();

DROP TRIGGER IF EXISTS trg_immutable_ledger_entries ON ledger_entries;
CREATE TRIGGER trg_immutable_ledger_entries
  BEFORE UPDATE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_record_mutation_fn();

DROP TRIGGER IF EXISTS trg_immutable_fee_quotes ON fee_quotes;
CREATE TRIGGER trg_immutable_fee_quotes
  BEFORE UPDATE OR DELETE ON fee_quotes
  FOR EACH ROW EXECUTE FUNCTION prevent_financial_record_mutation_fn();

-- 8. Performance Indexes for SQL-Aggregated Ledger & Operations Queries
CREATE INDEX IF NOT EXISTS idx_ledger_entries_sequestre_account
  ON ledger_entries(sequestre_id, account_code, direction);
CREATE INDEX IF NOT EXISTS idx_provider_attempts_sequestre
  ON provider_attempts(sequestre_id, dispatch_status);
CREATE INDEX IF NOT EXISTS idx_reconciliation_exceptions_sequestre
  ON reconciliation_exceptions(sequestre_id, status);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_status_next_attempt
  ON ai_jobs(status, next_attempt_at);
