-- Tango Stage 1 PostgreSQL Schema Migration (0001_initial)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'FREELANCER',
  display_name TEXT NOT NULL,
  business_name TEXT NOT NULL DEFAULT '',
  siret TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  kyc_status TEXT NOT NULL DEFAULT 'NOT_STARTED',
  psp_account_id TEXT,
  locale TEXT NOT NULL DEFAULT 'fr',
  email_notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo_persona BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS magic_link_tokens (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  consumed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  freelancer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  company_name TEXT NOT NULL,
  email TEXT NOT NULL,
  clean_completed_count INTEGER NOT NULL DEFAULT 0,
  injected_trusted_tier BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sequestres (
  id TEXT PRIMARY KEY,
  freelancer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  deliverable_scope TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  total_amount_cents INTEGER NOT NULL,
  funding_mode TEXT NOT NULL,
  deposit_bps INTEGER NOT NULL DEFAULT 3000,
  fee_bearer TEXT NOT NULL,
  relationship_tier TEXT NOT NULL,
  estimated_fee_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  current_version INTEGER NOT NULL DEFAULT 1,
  accepted_version INTEGER,
  sent_at TIMESTAMP,
  accepted_at TIMESTAMP,
  first_funded_at TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agreement_versions (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  content_hash TEXT NOT NULL,
  snapshot_json JSONB NOT NULL,
  accepted_at TIMESTAMP,
  accepted_by_name TEXT,
  accepted_by_email TEXT,
  acceptance_locale TEXT,
  acceptance_text_version TEXT,
  user_agent_summary TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_access_tokens (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  scoped_email TEXT NOT NULL,
  expires_at TIMESTAMP NOT NULL,
  revoked_at TIMESTAMP,
  last_accessed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS milestones (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  order_index INTEGER NOT NULL,
  label TEXT NOT NULL,
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  funded_cents INTEGER NOT NULL DEFAULT 0,
  released_cents INTEGER NOT NULL DEFAULT 0,
  refunded_cents INTEGER NOT NULL DEFAULT 0,
  due_rule TEXT NOT NULL,
  due_date TEXT,
  acceptance_criteria_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING_FUNDING',
  last_change_request_reason TEXT,
  submitted_at TIMESTAMP,
  approved_at TIMESTAMP,
  released_at TIMESTAMP,
  refunded_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS milestone_funding_allocations (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
  payment_id TEXT NOT NULL,
  allocated_cents INTEGER NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS deliverables (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  checklist_evidence_json JSONB NOT NULL,
  external_links_json JSONB NOT NULL,
  files_json JSONB NOT NULL,
  is_draft BOOLEAN NOT NULL DEFAULT FALSE,
  submitted_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  milestone_id TEXT REFERENCES milestones(id) ON DELETE SET NULL,
  funding_type TEXT NOT NULL,
  method TEXT NOT NULL,
  scenario TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  refunded_cents INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'EUR',
  status TEXT NOT NULL DEFAULT 'CREATED',
  provider_reference TEXT NOT NULL UNIQUE,
  failure_reason TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS psp_instructions (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
  dispute_id TEXT,
  instruction_type TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  provider_reference TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'PENDING',
  failure_reason TEXT,
  raw_webhook_envelope_json JSONB,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS disputes (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL REFERENCES milestones(id) ON DELETE CASCADE,
  opened_by_role TEXT NOT NULL,
  opened_by_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  evidence_files_json JSONB NOT NULL,
  evidence_notes_json JSONB NOT NULL,
  prior_milestone_state TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPENED',
  resolution_outcome TEXT,
  resolution_explanation TEXT,
  resolution_release_cents INTEGER,
  resolution_refund_cents INTEGER,
  internal_ops_notes_json JSONB NOT NULL,
  resolved_by_user_id TEXT,
  resolved_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ledger_accounts (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  normal_side TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ledger_transactions (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  milestone_id TEXT,
  transaction_type TEXT NOT NULL,
  origin_type TEXT NOT NULL,
  origin_id TEXT NOT NULL,
  description TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  reverses_transaction_id TEXT,
  metadata_json JSONB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS ledger_tx_origin_unique_idx
  ON ledger_transactions(origin_type, origin_id);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  transaction_id TEXT NOT NULL REFERENCES ledger_transactions(id) ON DELETE CASCADE,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  milestone_id TEXT,
  account_code TEXT NOT NULL,
  direction TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS webhook_inbox (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  provider_reference TEXT NOT NULL,
  sequestre_id TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  signature_status TEXT NOT NULL,
  processing_status TEXT NOT NULL DEFAULT 'PENDING',
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  raw_body TEXT NOT NULL,
  signature_header TEXT NOT NULL,
  processed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS outbox_events (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT,
  event_type TEXT NOT NULL,
  payload_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  attempts INTEGER NOT NULL DEFAULT 0,
  next_attempt_at TIMESTAMP NOT NULL DEFAULT NOW(),
  last_error TEXT,
  processed_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS draft_invoices (
  id TEXT PRIMARY KEY,
  freelancer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sequestre_id TEXT NOT NULL REFERENCES sequestres(id) ON DELETE CASCADE,
  milestone_id TEXT REFERENCES milestones(id) ON DELETE SET NULL,
  invoice_number TEXT NOT NULL,
  issue_date_iso TEXT NOT NULL,
  due_date_iso TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  line_items_json JSONB NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ai_actions (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  sequestre_id TEXT REFERENCES sequestres(id) ON DELETE CASCADE,
  job_type TEXT NOT NULL,
  status TEXT NOT NULL,
  input_hash TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0,
  cost_euro_cents INTEGER NOT NULL DEFAULT 0,
  output_json JSONB,
  human_decision TEXT,
  edited_output_json JSONB,
  advisory_feedback TEXT,
  decided_by_user_id TEXT,
  decided_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  sequestre_id TEXT REFERENCES sequestres(id) ON DELETE CASCADE,
  recipient_email TEXT NOT NULL,
  category TEXT NOT NULL,
  title_fr TEXT NOT NULL,
  title_en TEXT NOT NULL,
  body_fr TEXT NOT NULL,
  body_en TEXT NOT NULL,
  email_delivery_status TEXT NOT NULL DEFAULT 'DELIVERED_LOCAL',
  read_at TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  sequestre_id TEXT,
  actor_role TEXT NOT NULL,
  actor_id TEXT,
  actor_label TEXT NOT NULL,
  action TEXT NOT NULL,
  summary_fr TEXT NOT NULL,
  summary_en TEXT NOT NULL,
  metadata_json JSONB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pilot_signups (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  activity_sector TEXT NOT NULL,
  annual_billing_band TEXT NOT NULL,
  intended_project_summary TEXT NOT NULL,
  consent_given BOOLEAN NOT NULL,
  acquisition_source TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'fr',
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS analytics_events (
  id TEXT PRIMARY KEY,
  event_name TEXT NOT NULL,
  user_id TEXT,
  sequestre_id TEXT,
  milestone_id TEXT,
  properties_json JSONB NOT NULL,
  occurred_at TIMESTAMP NOT NULL DEFAULT NOW()
);
