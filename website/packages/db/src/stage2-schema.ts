import {
  pgTable,
  text,
  integer,
  bigint,
  boolean,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import type {
  AuthenticationStrength,
  ExtendedKycStatus,
  MilestoneTranchePricingResult,
  PaymentRail,
  ProviderAttemptStatus,
  ReconciliationExceptionSeverity,
  ReconciliationExceptionStatus,
  StaffPermissionRole,
  StorageQuarantineStatus,
} from "@tango/domain";
import type { SettlementReportLine } from "@tango/ledger";
import type {
  BankTransferInstructions,
  FailureClassification,
} from "@tango/payments";

export const schemaMigrations = pgTable("schema_migrations", {
  version: text("version").primaryKey(),
  checksum: text("checksum").notNull(),
  appliedAt: timestamp("applied_at").notNull().defaultNow(),
});

export const platformControls = pgTable("platform_controls", {
  id: text("id").primaryKey(),
  emergencyStopActive: boolean("emergency_stop_active").notNull().default(false),
  emergencyStopReason: text("emergency_stop_reason"),
  aiKillSwitchActive: boolean("ai_kill_switch_active").notNull().default(false),
  liveCohortUserIdsJson: jsonb("live_cohort_user_ids_json")
    .$type<string[]>()
    .notNull()
    .default([]),
  liveMaxPerTxCents: bigint("live_max_per_tx_cents", { mode: "number" })
    .notNull()
    .default(0),
  liveMaxAggregateCents: bigint("live_max_aggregate_cents", { mode: "number" })
    .notNull()
    .default(0),
  updatedByUserId: text("updated_by_user_id"),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const distributedRateLimits = pgTable("distributed_rate_limits", {
  bucketKey: text("bucket_key").primaryKey(),
  windowStartMs: bigint("window_start_ms", { mode: "number" }).notNull(),
  requestCount: integer("request_count").notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const workerLeases = pgTable("worker_leases", {
  leaseKey: text("lease_key").primaryKey(),
  workerId: text("worker_id").notNull(),
  fencingToken: bigint("fencing_token", { mode: "number" }).notNull().default(1),
  heartbeatAt: timestamp("heartbeat_at").notNull().defaultNow(),
  expiresAt: timestamp("expires_at").notNull(),
  draining: boolean("draining").notNull().default(false),
});

export const staffRoleAssignments = pgTable("staff_role_assignments", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  staffRole: text("staff_role").$type<StaffPermissionRole>().notNull(),
  grantedByUserId: text("granted_by_user_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const staffMfaCredentials = pgTable("staff_mfa_credentials", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  credentialId: text("credential_id").notNull().unique(),
  publicKeySpki: text("public_key_spki").notNull(),
  signCount: bigint("sign_count", { mode: "number" }).notNull().default(0),
  label: text("label").notNull(),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const staffRecoveryCodes = pgTable("staff_recovery_codes", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  codeHash: text("code_hash").notNull().unique(),
  consumedAt: timestamp("consumed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const makerCheckerApprovals = pgTable("maker_checker_approvals", {
  id: text("id").primaryKey(),
  actionType: text("action_type").notNull(),
  targetEntityType: text("target_entity_type").notNull(),
  targetEntityId: text("target_entity_id").notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull().default(0),
  payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull(),
  makerUserId: text("maker_user_id").notNull(),
  makerReason: text("maker_reason").notNull(),
  status: text("status")
    .$type<"PENDING_CHECKER" | "APPROVED" | "REJECTED">()
    .notNull()
    .default("PENDING_CHECKER"),
  checkerUserId: text("checker_user_id"),
  checkerReason: text("checker_reason"),
  decidedAt: timestamp("decided_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const privilegedAuditLogs = pgTable("privileged_audit_logs", {
  id: text("id").primaryKey(),
  actorUserId: text("actor_user_id").notNull(),
  staffRolesJson: jsonb("staff_roles_json")
    .$type<StaffPermissionRole[]>()
    .notNull(),
  authStrength: text("auth_strength").$type<AuthenticationStrength>().notNull(),
  actionKind: text("action_kind").notNull(),
  accessCategory: text("access_category")
    .$type<"PRIVILEGED_READ" | "PRIVILEGED_MUTATION" | "BREAK_GLASS">()
    .notNull(),
  targetType: text("target_type").notNull(),
  targetId: text("target_id"),
  breakGlass: boolean("break_glass").notNull().default(false),
  justification: text("justification").notNull(),
  metadataJson: jsonb("metadata_json")
    .$type<Record<string, unknown>>()
    .notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const clientGuestSessions = pgTable("client_guest_sessions", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id").notNull(),
  accessTokenId: text("access_token_id").notNull(),
  sessionTokenHash: text("session_token_hash").notNull().unique(),
  rotatedFromId: text("rotated_from_id"),
  expiresAt: timestamp("expires_at").notNull(),
  revokedAt: timestamp("revoked_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const hostedReturnNonces = pgTable("hosted_return_nonces", {
  nonce: text("nonce").primaryKey(),
  sequestreId: text("sequestre_id").notNull(),
  intentId: text("intent_id").notNull(),
  guestSessionId: text("guest_session_id"),
  status: text("status")
    .$type<"ISSUED" | "CONSUMED_UX_ONLY" | "EXPIRED">()
    .notNull()
    .default("ISSUED"),
  expiresAt: timestamp("expires_at").notNull(),
  consumedAt: timestamp("consumed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const storedEvidenceObjects = pgTable("stored_evidence_objects", {
  storageKey: text("storage_key").primaryKey(),
  sequestreId: text("sequestre_id"),
  uploadedByActorId: text("uploaded_by_actor_id").notNull(),
  namespace: text("namespace").notNull(),
  originalFilename: text("original_filename").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
  expectedSha256: text("expected_sha256").notNull(),
  etagVersion: text("etag_version").notNull(),
  quarantineStatus: text("quarantine_status")
    .$type<StorageQuarantineStatus>()
    .notNull()
    .default("UPLOADED"),
  scannerVerdict: text("scanner_verdict").notNull().default("PENDING"),
  legalHold: boolean("legal_hold").notNull().default(false),
  legalHoldReason: text("legal_hold_reason"),
  deletedAt: timestamp("deleted_at"),
  scannedAt: timestamp("scanned_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const dsrDeletionRequests = pgTable("dsr_deletion_requests", {
  id: text("id").primaryKey(),
  subjectUserId: text("subject_user_id"),
  subjectEmail: text("subject_email").notNull(),
  status: text("status")
    .$type<"QUEUED" | "COMPLETED" | "PARTIAL_LEGAL_HOLD">()
    .notNull()
    .default("QUEUED"),
  retainedLegalHoldKeysJson: jsonb("retained_legal_hold_keys_json")
    .$type<string[]>()
    .notNull()
    .default([]),
  purgedKeysJson: jsonb("purged_keys_json")
    .$type<string[]>()
    .notNull()
    .default([]),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const paymentIntents = pgTable("payment_intents", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id").notNull(),
  agreementVersion: integer("agreement_version").notNull(),
  actorId: text("actor_id").notNull(),
  actorRole: text("actor_role").$type<"CLIENT" | "FREELANCER" | "OPS">().notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  requestFingerprint: text("request_fingerprint").notNull(),
  rail: text("rail").$type<PaymentRail>().notNull(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  grossChargeCents: bigint("gross_charge_cents", { mode: "number" }),
  currency: text("currency").$type<"EUR">().notNull().default("EUR"),
  feeQuoteId: text("fee_quote_id"),
  status: text("status")
    .$type<ProviderAttemptStatus | "CANCELLED">()
    .notNull()
    .default("DISPATCH_PENDING"),
  hostedRedirectUrl: text("hosted_redirect_url"),
  bankTransferInstructionsJson: jsonb("bank_transfer_instructions_json").$type<
    BankTransferInstructions | null
  >(),
  returnNonce: text("return_nonce"),
  environmentMode: text("environment_mode")
    .$type<"simulated" | "sandbox" | "live">()
    .notNull()
    .default("simulated"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const fundingReservations = pgTable("funding_reservations", {
  id: text("id").primaryKey(),
  intentId: text("intent_id").notNull(),
  sequestreId: text("sequestre_id").notNull(),
  milestoneId: text("milestone_id").notNull(),
  reservedCents: bigint("reserved_cents", { mode: "number" }).notNull(),
  status: text("status")
    .$type<"RESERVED" | "CONFIRMED" | "RELEASED_RESERVATION">()
    .notNull()
    .default("RESERVED"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const providerAttempts = pgTable("provider_attempts", {
  id: text("id").primaryKey(),
  intentId: text("intent_id"),
  instructionId: text("instruction_id"),
  sequestreId: text("sequestre_id").notNull(),
  attemptNumber: integer("attempt_number").notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  requestFingerprint: text("request_fingerprint").notNull(),
  providerReference: text("provider_reference"), // Nullable until provider assigns!
  dispatchStatus: text("dispatch_status")
    .$type<ProviderAttemptStatus>()
    .notNull()
    .default("DISPATCH_PENDING"),
  failureClassification: text("failure_classification")
    .$type<FailureClassification>()
    .notNull()
    .default("NONE"),
  failureMessage: text("failure_message"),
  lookedUpAt: timestamp("looked_up_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const kycVerifications = pgTable("kyc_verifications", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  providerName: text("provider_name").notNull(),
  providerAccountId: text("provider_account_id").notNull(),
  verificationSessionId: text("verification_session_id"),
  status: text("status")
    .$type<ExtendedKycStatus>()
    .notNull()
    .default("NOT_STARTED"),
  requirementsJson: jsonb("requirements_json")
    .$type<string[]>()
    .notNull()
    .default([]),
  reasonCodesJson: jsonb("reason_codes_json")
    .$type<string[]>()
    .notNull()
    .default([]),
  canAcceptFunding: boolean("can_accept_funding").notNull().default(false),
  canReceivePayout: boolean("can_receive_payout").notNull().default(false),
  legalHold: boolean("legal_hold").notNull().default(true),
  verifiedAt: timestamp("verified_at"),
  expiresAt: timestamp("expires_at"),
  lastCheckedAt: timestamp("last_checked_at").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const webhookRejections = pgTable("webhook_rejections", {
  id: text("id").primaryKey(),
  claimedEventId: text("claimed_event_id"),
  rejectionReason: text("rejection_reason").notNull(),
  payloadSha256: text("payload_sha256").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const feeQuotes = pgTable("fee_quotes", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id").notNull(),
  agreementVersion: integer("agreement_version").notNull(),
  rateCardVersion: text("rate_card_version").notNull(),
  relationshipTier: text("relationship_tier").notNull(),
  tierEvidenceSummary: text("tier_evidence_summary").notNull(),
  feeBearer: text("fee_bearer").notNull(),
  principalBaseCents: bigint("principal_base_cents", { mode: "number" }).notNull(),
  feeHtCents: bigint("fee_ht_cents", { mode: "number" }).notNull(),
  vatRateBps: integer("vat_rate_bps").notNull(),
  vatCents: bigint("vat_cents", { mode: "number" }).notNull(),
  feeTtcCents: bigint("fee_ttc_cents", { mode: "number" }).notNull(),
  clientShareTtcCents: bigint("client_share_ttc_cents", {
    mode: "number",
  }).notNull(),
  freelancerShareTtcCents: bigint("freelancer_share_ttc_cents", {
    mode: "number",
  }).notNull(),
  grossChargeCents: bigint("gross_charge_cents", { mode: "number" }).notNull(),
  netSettlementCents: bigint("net_settlement_cents", {
    mode: "number",
  }).notNull(),
  trancheBreakdownJson: jsonb("tranche_breakdown_json").$type<
    MilestoneTranchePricingResult[]
  >(),
  feeCollectionEnabled: boolean("fee_collection_enabled")
    .notNull()
    .default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const reconciliationReports = pgTable("reconciliation_reports", {
  id: text("id").primaryKey(),
  sourceProvider: text("source_provider").notNull(),
  periodStartIso: text("period_start_iso").notNull(),
  periodEndIso: text("period_end_iso").notNull(),
  reportSha256: text("report_sha256").notNull().unique(),
  linesJson: jsonb("lines_json").$type<SettlementReportLine[]>().notNull(),
  importedByUserId: text("imported_by_user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const reconciliationRuns = pgTable("reconciliation_runs", {
  id: text("id").primaryKey(),
  reportId: text("report_id").notNull(),
  matchedCount: integer("matched_count").notNull(),
  exceptionCount: integer("exception_count").notNull(),
  status: text("status")
    .$type<"CLEAN" | "VARIANCE_DETECTED">()
    .notNull(),
  executedByUserId: text("executed_by_user_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const reconciliationMatches = pgTable("reconciliation_matches", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull(),
  matchKey: text("match_key").notNull(),
  providerReference: text("provider_reference").notNull(),
  sequestreId: text("sequestre_id").notNull(),
  movementType: text("movement_type").notNull(),
  matchedAmountCents: bigint("matched_amount_cents", {
    mode: "number",
  }).notNull(),
  internalTransactionId: text("internal_transaction_id").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const reconciliationExceptions = pgTable("reconciliation_exceptions", {
  id: text("id").primaryKey(),
  runId: text("run_id"),
  sequestreId: text("sequestre_id"),
  exceptionCode: text("exception_code").notNull(),
  matchingKey: text("matching_key").notNull(),
  providerReference: text("provider_reference").notNull(),
  expectedAmountCents: bigint("expected_amount_cents", {
    mode: "number",
  }).notNull(),
  actualAmountCents: bigint("actual_amount_cents", {
    mode: "number",
  }).notNull(),
  varianceCents: bigint("variance_cents", { mode: "number" }).notNull(),
  severity: text("severity").$type<ReconciliationExceptionSeverity>().notNull(),
  status: text("status")
    .$type<ReconciliationExceptionStatus>()
    .notNull()
    .default("OPEN"),
  ownerRole: text("owner_role").notNull().default("FINANCE_OPERATOR"),
  summary: text("summary").notNull(),
  compensatingTransactionId: text("compensating_transaction_id"),
  resolvedByUserId: text("resolved_by_user_id"),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const ordinaryInvoices = pgTable("ordinary_invoices", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id").notNull(),
  freelancerId: text("freelancer_id").notNull(),
  documentKind: text("document_kind")
    .$type<"INVOICE" | "CREDIT_NOTE">()
    .notNull(),
  documentNumber: text("document_number").notNull().unique(),
  reversesInvoiceId: text("reverses_invoice_id"),
  isDraft: boolean("is_draft").notNull().default(true),
  amountHtCents: bigint("amount_ht_cents", { mode: "number" }).notNull(),
  vatCents: bigint("vat_cents", { mode: "number" }).notNull(),
  amountTtcCents: bigint("amount_ttc_cents", { mode: "number" }).notNull(),
  partyTaxSnapshotJson: jsonb("party_tax_snapshot_json")
    .$type<Record<string, unknown>>()
    .notNull(),
  operationCategory: text("operation_category")
    .$type<"PS" | "LB" | "LBPS">()
    .notNull()
    .default("PS"),
  clientSiren: text("client_siren"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const aiJobs = pgTable("ai_jobs", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull(),
  sequestreId: text("sequestre_id"),
  jobKind: text("job_kind").notNull(),
  status: text("status")
    .$type<
      | "QUEUED"
      | "RUNNING"
      | "COMPLETED_ADVISORY"
      | "NEEDS_REVIEW"
      | "APPROVED"
      | "EDITED"
      | "REJECTED"
      | "FAILED"
      | "UNAVAILABLE"
      | "DEAD_LETTER"
    >()
    .notNull()
    .default("QUEUED"),
  leaseWorkerId: text("lease_worker_id"),
  fencingToken: bigint("fencing_token", { mode: "number" }).notNull().default(0),
  leaseExpiresAt: timestamp("lease_expires_at"),
  attempts: integer("attempts").notNull().default(0),
  maxAttempts: integer("max_attempts").notNull().default(3),
  nextAttemptAt: timestamp("next_attempt_at").notNull().defaultNow(),
  inputHash: text("input_hash").notNull(),
  sanitizedInputJson: jsonb("sanitized_input_json")
    .$type<Record<string, unknown>>()
    .notNull(),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  promptVersion: text("prompt_version").notNull(),
  tokensIn: integer("tokens_in").notNull().default(0),
  tokensOut: integer("tokens_out").notNull().default(0),
  costEuroCents: integer("cost_euro_cents").notNull().default(0),
  outputJson: jsonb("output_json").$type<unknown>(),
  humanDecision: text("human_decision").$type<
    "APPROVED" | "EDITED" | "REJECTED" | null
  >(),
  editedOutputJson: jsonb("edited_output_json").$type<unknown>(),
  sampledForWeeklyReview: boolean("sampled_for_weekly_review")
    .notNull()
    .default(false),
  weeklyReviewVerdict: text("weekly_review_verdict").$type<
    "ACCURATE" | "NEEDS_TUNING" | null
  >(),
  lastError: text("last_error"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const lemonwayEmulatorRecords = pgTable("lemonway_emulator_records", {
  recordKey: text("record_key").primaryKey(),
  recordKind: text("record_kind").notNull(),
  payloadJson: jsonb("payload_json")
    .$type<Record<string, unknown>>()
    .notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export type PspInstructionLegKind =
  | "P2P_NET_PRINCIPAL"
  | "P2P_PLATFORM_FEE"
  | "MONEY_OUT_PAYOUT"
  | "REFUND_SOURCE"
  | "P2P_PSP_FEE_RECOVERY";

export type PspInstructionLegStatus =
  | "PENDING"
  | "SUCCEEDED"
  | "FAILED"
  | "UNKNOWN_OUTCOME";

export const pspInstructionLegs = pgTable("psp_instruction_legs", {
  id: text("id").primaryKey(),
  instructionId: text("instruction_id").notNull(),
  sequestreId: text("sequestre_id").notNull(),
  legKind: text("leg_kind").$type<PspInstructionLegKind>().notNull(),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
  sourceAccountId: text("source_account_id"),
  destinationAccountId: text("destination_account_id"),
  providerLegRef: text("provider_leg_ref"),
  status: text("status")
    .$type<PspInstructionLegStatus>()
    .notNull()
    .default("PENDING"),
  failureMessage: text("failure_message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const disputeProposals = pgTable("dispute_proposals", {
  id: text("id").primaryKey(),
  disputeId: text("dispute_id").notNull(),
  sequestreId: text("sequestre_id").notNull(),
  milestoneId: text("milestone_id").notNull(),
  roundNumber: integer("round_number").notNull(),
  proposedByRole: text("proposed_by_role")
    .$type<"CLIENT" | "FREELANCER" | "MEDIATOR">()
    .notNull(),
  proposedByLabel: text("proposed_by_label").notNull(),
  proposalKind: text("proposal_kind")
    .$type<"RESUME_DELIVERY" | "RELEASE_PRINCIPAL" | "REFUND_ALL" | "SPLIT">()
    .notNull(),
  releaseCents: bigint("release_cents", { mode: "number" }).notNull().default(0),
  refundCents: bigint("refund_cents", { mode: "number" }).notNull().default(0),
  rationale: text("rationale").notNull(),
  status: text("status")
    .$type<"OPEN" | "ACCEPTED" | "REJECTED" | "SUPERSEDED" | "EXPIRED">()
    .notNull()
    .default("OPEN"),
  decidedByRole: text("decided_by_role"),
  decidedAt: timestamp("decided_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const disputeMessages = pgTable("dispute_messages", {
  id: text("id").primaryKey(),
  disputeId: text("dispute_id").notNull(),
  sequestreId: text("sequestre_id").notNull(),
  authorRole: text("author_role")
    .$type<"CLIENT" | "FREELANCER" | "MEDIATOR" | "OPS">()
    .notNull(),
  authorLabel: text("author_label").notNull(),
  bodyText: text("body_text").notNull(),
  evidenceKeysJson: jsonb("evidence_keys_json")
    .$type<string[]>()
    .notNull()
    .default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const emailSuppressions = pgTable("email_suppressions", {
  email: text("email").primaryKey(),
  reason: text("reason")
    .$type<"HARD_BOUNCE" | "SPAM_COMPLAINT" | "MANUAL_SUPPRESSION">()
    .notNull(),
  sourceProvider: text("source_provider").notNull().default("unknown"),
  suppressedAt: timestamp("suppressed_at").notNull().defaultNow(),
});

export const emailReceipts = pgTable("email_receipts", {
  id: text("id").primaryKey(),
  providerMessageId: text("provider_message_id").unique(),
  sequestreId: text("sequestre_id"),
  milestoneId: text("milestone_id"),
  recipientEmail: text("recipient_email").notNull(),
  category: text("category").notNull(),
  deliveryState: text("delivery_state").notNull().default("QUEUED"),
  suppressionReason: text("suppression_reason"),
  approvedByUserId: text("approved_by_user_id"),
  occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});
