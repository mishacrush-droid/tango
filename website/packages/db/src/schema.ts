import {
  pgTable,
  text,
  integer,
  bigint,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type {
  AgreementVersionSnapshot,
  DisputeResolutionOutcome,
  DisputeStatus,
  FeeBearer,
  FundingMode,
  KycStatus,
  MilestoneStatus,
  PaymentStatus,
  RelationshipTier,
  SequestreStatus,
  AiJobStatus,
} from "@tango/domain";
import type {
  LedgerAccountCode,
  LedgerEntryDirection,
  LedgerTransactionMetadata,
  LedgerTransactionType,
} from "@tango/ledger";
import type { StoredFileMetadata } from "@tango/storage";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  role: text("role").$type<"FREELANCER" | "OPS">().notNull().default("FREELANCER"),
  displayName: text("display_name").notNull(),
  businessName: text("business_name").notNull().default(""),
  siret: text("siret").notNull().default(""),
  address: text("address").notNull().default(""),
  kycStatus: text("kyc_status")
    .$type<KycStatus>()
    .notNull()
    .default("NOT_STARTED"),
  pspAccountId: text("psp_account_id"),
  pspOnboardingId: text("psp_onboarding_id"),
  pspOnboardingUrl: text("psp_onboarding_url"),
  pspPayoutIbanId: text("psp_payout_iban_id"),
  pspPayoutIbanMasked: text("psp_payout_iban_masked"),
  pspPayoutIbanStatus: integer("psp_payout_iban_status"),
  legalForm: text("legal_form")
    .$type<"MICRO_ENTREPRENEUR" | "EI" | "SOCIETE">()
    .notNull()
    .default("SOCIETE"),
  vatNumber: text("vat_number"),
  vatExempt293b: boolean("vat_exempt_293b").notNull().default(false),
  vatOnDebits: boolean("vat_on_debits").notNull().default(false),
  rcsCity: text("rcs_city"),
  shareCapitalCents: bigint("share_capital_cents", { mode: "number" }),
  lemonwayCguVersionAccepted: text("lemonway_cgu_version_accepted"),
  lemonwayCguAcceptedAt: timestamp("lemonway_cgu_accepted_at"),
  locale: text("locale").$type<"fr" | "en">().notNull().default("fr"),
  emailNotificationsEnabled: boolean("email_notifications_enabled")
    .notNull()
    .default(true),
  isDemoPersona: boolean("is_demo_persona").notNull().default(false),
  isSandbox: boolean("is_sandbox").notNull().default(false),
  sandboxSessionId: text("sandbox_session_id"),
  sandboxExpiresAt: timestamp("sandbox_expires_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  authStrength: text("auth_strength")
    .$type<"SESSION_ONLY" | "WEBAUTHN_MFA" | "RECOVERY_CODE_MFA">()
    .notNull()
    .default("SESSION_ONLY"),
  mfaVerifiedAt: timestamp("mfa_verified_at"),
  revokedAt: timestamp("revoked_at"),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const magicLinkTokens = pgTable("magic_link_tokens", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  consumedAt: timestamp("consumed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const clients = pgTable("clients", {
  id: text("id").primaryKey(),
  freelancerId: text("freelancer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  companyName: text("company_name").notNull(),
  email: text("email").notNull(),
  siren: text("siren"),
  vatNumber: text("vat_number"),
  billingAddress: text("billing_address"),
  deliveryAddress: text("delivery_address"),
  b2bAttestedAt: timestamp("b2b_attested_at"),
  lemonwayCguVersionAccepted: text("lemonway_cgu_version_accepted"),
  lemonwayCguAcceptedAt: timestamp("lemonway_cgu_accepted_at"),
  cleanCompletedCount: integer("clean_completed_count").notNull().default(0),
  injectedTrustedTier: boolean("injected_trusted_tier").notNull().default(false),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const sequestres = pgTable("sequestres", {
  id: text("id").primaryKey(),
  freelancerId: text("freelancer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  clientId: text("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description").notNull(),
  deliverableScope: text("deliverable_scope").notNull(),
  currency: text("currency").$type<"EUR">().notNull().default("EUR"),
  totalAmountCents: integer("total_amount_cents").notNull(),
  fundingMode: text("funding_mode").$type<FundingMode>().notNull(),
  depositBps: integer("deposit_bps").notNull().default(3000),
  feeBearer: text("fee_bearer").$type<FeeBearer>().notNull(),
  relationshipTier: text("relationship_tier").$type<RelationshipTier>().notNull(),
  estimatedFeeCents: integer("estimated_fee_cents").notNull(),
  status: text("status").$type<SequestreStatus>().notNull().default("DRAFT"),
  currentVersion: integer("current_version").notNull().default(1),
  acceptedVersion: integer("accepted_version"),
  environmentMode: text("environment_mode")
    .$type<"simulated" | "sandbox" | "live">()
    .notNull()
    .default("simulated"),
  reconciliationHold: boolean("reconciliation_hold").notNull().default(false),
  reconciliationHoldReason: text("reconciliation_hold_reason"),
  kycRestrictionHold: boolean("kyc_restriction_hold").notNull().default(false),
  feeQuoteId: text("fee_quote_id"),
  escrowWalletId: text("escrow_wallet_id"),
  aiOptOut: boolean("ai_opt_out").notNull().default(false),
  contractTemplateId: text("contract_template_id"),
  contractTemplateVersion: text("contract_template_version"),
  ipTransferMode: text("ip_transfer_mode").notNull().default("ON_FULL_RELEASE"),
  sentAt: timestamp("sent_at"),
  acceptedAt: timestamp("accepted_at"),
  firstFundedAt: timestamp("first_funded_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const agreementVersions = pgTable("agreement_versions", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id")
    .notNull()
    .references(() => sequestres.id, { onDelete: "cascade" }),
  versionNumber: integer("version_number").notNull(),
  contentHash: text("content_hash").notNull(),
  snapshotJson: jsonb("snapshot_json")
    .$type<AgreementVersionSnapshot>()
    .notNull(),
  acceptedAt: timestamp("accepted_at"),
  acceptedByName: text("accepted_by_name"),
  acceptedByEmail: text("accepted_by_email"),
  acceptanceLocale: text("acceptance_locale").$type<"fr" | "en">(),
  acceptanceTextVersion: text("acceptance_text_version"),
  userAgentSummary: text("user_agent_summary"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const clientAccessTokens = pgTable("client_access_tokens", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id")
    .notNull()
    .references(() => sequestres.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  scopedEmail: text("scoped_email").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  revokedAt: timestamp("revoked_at"),
  lastAccessedAt: timestamp("last_accessed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const milestones = pgTable("milestones", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id")
    .notNull()
    .references(() => sequestres.id, { onDelete: "cascade" }),
  orderIndex: integer("order_index").notNull(),
  label: text("label").notNull(),
  description: text("description").notNull(),
  amountCents: integer("amount_cents").notNull(),
  fundedCents: integer("funded_cents").notNull().default(0),
  releasedCents: integer("released_cents").notNull().default(0),
  refundedCents: integer("refunded_cents").notNull().default(0),
  dueRule: text("due_rule").notNull(),
  dueDate: text("due_date"),
  acceptanceCriteriaJson: jsonb("acceptance_criteria_json")
    .$type<string[]>()
    .notNull(),
  criteriaJson: jsonb("criteria_json").$type<Array<Record<string, unknown>>>(),
  reviewWindowBusinessDays: integer("review_window_business_days")
    .notNull()
    .default(7),
  reviewDeadlineAt: timestamp("review_deadline_at"),
  reviewExtendedAt: timestamp("review_extended_at"),
  maxRevisionRounds: integer("max_revision_rounds").notNull().default(2),
  revisionCount: integer("revision_count").notNull().default(0),
  deliveryManifestSha256: text("delivery_manifest_sha256"),
  status: text("status")
    .$type<MilestoneStatus>()
    .notNull()
    .default("PENDING_FUNDING"),
  lastChangeRequestReason: text("last_change_request_reason"),
  submittedAt: timestamp("submitted_at"),
  approvedAt: timestamp("approved_at"),
  releasedAt: timestamp("released_at"),
  refundedAt: timestamp("refunded_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const milestoneFundingAllocations = pgTable(
  "milestone_funding_allocations",
  {
    id: text("id").primaryKey(),
    sequestreId: text("sequestre_id")
      .notNull()
      .references(() => sequestres.id, { onDelete: "cascade" }),
    milestoneId: text("milestone_id")
      .notNull()
      .references(() => milestones.id, { onDelete: "cascade" }),
    paymentId: text("payment_id").notNull(),
    allocatedCents: integer("allocated_cents").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  }
);

export interface DeliverableCriterionEvidence {
  criterion: string;
  met: boolean;
  evidenceNote: string;
}

export interface DeliverableExternalLink {
  label: string;
  url: string;
}

export const deliverables = pgTable("deliverables", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id")
    .notNull()
    .references(() => sequestres.id, { onDelete: "cascade" }),
  milestoneId: text("milestone_id")
    .notNull()
    .references(() => milestones.id, { onDelete: "cascade" }),
  message: text("message").notNull(),
  checklistEvidenceJson: jsonb("checklist_evidence_json")
    .$type<DeliverableCriterionEvidence[]>()
    .notNull(),
  externalLinksJson: jsonb("external_links_json")
    .$type<DeliverableExternalLink[]>()
    .notNull(),
  filesJson: jsonb("files_json").$type<StoredFileMetadata[]>().notNull(),
  isDraft: boolean("is_draft").notNull().default(false),
  submittedAt: timestamp("submitted_at").notNull().defaultNow(),
});

export const payments = pgTable("payments", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id")
    .notNull()
    .references(() => sequestres.id, { onDelete: "cascade" }),
  milestoneId: text("milestone_id").references(() => milestones.id, {
    onDelete: "set null",
  }),
  fundingType: text("funding_type")
    .$type<"INITIAL_ACOMPTE" | "FULL_FUNDING" | "MILESTONE_TOP_UP">()
    .notNull(),
  method: text("method").$type<"CARD" | "SEPA_TRANSFER">().notNull(),
  scenario: text("scenario").notNull(),
  amountCents: integer("amount_cents").notNull(),
  refundedCents: integer("refunded_cents").notNull().default(0),
  currency: text("currency").$type<"EUR">().notNull().default("EUR"),
  status: text("status").$type<PaymentStatus>().notNull().default("CREATED"),
  providerReference: text("provider_reference").notNull().unique(),
  intentId: text("intent_id"),
  rail: text("rail").notNull().default("SIMULATED_CARD"),
  settledAt: timestamp("settled_at"),
  cancelledAt: timestamp("cancelled_at"),
  lateSettlementException: boolean("late_settlement_exception")
    .notNull()
    .default(false),
  failureReason: text("failure_reason"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const pspInstructions = pgTable("psp_instructions", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id")
    .notNull()
    .references(() => sequestres.id, { onDelete: "cascade" }),
  milestoneId: text("milestone_id")
    .notNull()
    .references(() => milestones.id, { onDelete: "cascade" }),
  disputeId: text("dispute_id"),
  sourcePaymentId: text("source_payment_id"),
  idempotencyKey: text("idempotency_key"),
  requestFingerprint: text("request_fingerprint"),
  instructionType: text("instruction_type")
    .$type<"RELEASE" | "REFUND">()
    .notNull(),
  amountCents: integer("amount_cents").notNull(),
  nonRefundablePspFeeCents: bigint("non_refundable_psp_fee_cents", {
    mode: "number",
  })
    .notNull()
    .default(0),
  platformFeeTtcCents: bigint("platform_fee_ttc_cents", {
    mode: "number",
  })
    .notNull()
    .default(0),
  providerReference: text("provider_reference").notNull().unique(),
  secondaryProviderReference: text("secondary_provider_reference"),
  status: text("status")
    .$type<"PENDING" | "SUCCEEDED" | "FAILED">()
    .notNull()
    .default("PENDING"),
  failureReason: text("failure_reason"),
  rawWebhookEnvelopeJson: jsonb("raw_webhook_envelope_json").$type<{
    rawBody: string;
    signatureHeader: string;
  }>(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export interface DisputeOpsNote {
  id: string;
  authorName: string;
  note: string;
  createdAtIso: string;
}

export const disputes = pgTable("disputes", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id")
    .notNull()
    .references(() => sequestres.id, { onDelete: "cascade" }),
  milestoneId: text("milestone_id")
    .notNull()
    .references(() => milestones.id, { onDelete: "cascade" }),
  openedByRole: text("opened_by_role")
    .$type<"CLIENT" | "FREELANCER">()
    .notNull(),
  openedByName: text("opened_by_name").notNull(),
  reason: text("reason").notNull(),
  evidenceFilesJson: jsonb("evidence_files_json")
    .$type<StoredFileMetadata[]>()
    .notNull(),
  evidenceNotesJson: jsonb("evidence_notes_json")
    .$type<Array<{ author: string; text: string; createdAtIso: string }>>()
    .notNull(),
  priorMilestoneState: text("prior_milestone_state")
    .$type<MilestoneStatus>()
    .notNull(),
  status: text("status").$type<DisputeStatus>().notNull().default("OPENED"),
  resolutionOutcome: text("resolution_outcome").$type<DisputeResolutionOutcome>(),
  resolutionExplanation: text("resolution_explanation"),
  resolutionReleaseCents: integer("resolution_release_cents"),
  resolutionRefundCents: integer("resolution_refund_cents"),
  internalOpsNotesJson: jsonb("internal_ops_notes_json")
    .$type<DisputeOpsNote[]>()
    .notNull(),
  resolvedByUserId: text("resolved_by_user_id"),
  resolvedAt: timestamp("resolved_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const ledgerAccounts = pgTable("ledger_accounts", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id")
    .notNull()
    .references(() => sequestres.id, { onDelete: "cascade" }),
  code: text("code").$type<LedgerAccountCode>().notNull(),
  normalSide: text("normal_side").$type<"DEBIT" | "CREDIT">().notNull(),
  currency: text("currency").$type<"EUR">().notNull().default("EUR"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const ledgerTransactions = pgTable(
  "ledger_transactions",
  {
    id: text("id").primaryKey(),
    sequestreId: text("sequestre_id")
      .notNull()
      .references(() => sequestres.id, { onDelete: "cascade" }),
    milestoneId: text("milestone_id"),
    transactionType: text("transaction_type")
      .$type<LedgerTransactionType>()
      .notNull(),
    originType: text("origin_type").notNull(),
    originId: text("origin_id").notNull(),
    description: text("description").notNull(),
    currency: text("currency").$type<"EUR">().notNull().default("EUR"),
    reversesTransactionId: text("reverses_transaction_id"),
    chartVersion: text("chart_version")
      .notNull()
      .default("CHART_V1_STAGE1_MIRROR"),
    isLiveRecord: boolean("is_live_record").notNull().default(false),
    metadataJson: jsonb("metadata_json")
      .$type<LedgerTransactionMetadata>()
      .notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ledger_tx_origin_unique_idx").on(
      table.originType,
      table.originId
    ),
  ]
);

export const ledgerEntries = pgTable("ledger_entries", {
  id: text("id").primaryKey(),
  transactionId: text("transaction_id")
    .notNull()
    .references(() => ledgerTransactions.id, { onDelete: "cascade" }),
  sequestreId: text("sequestre_id")
    .notNull()
    .references(() => sequestres.id, { onDelete: "cascade" }),
  milestoneId: text("milestone_id"),
  accountCode: text("account_code").$type<LedgerAccountCode>().notNull(),
  direction: text("direction").$type<LedgerEntryDirection>().notNull(),
  amountCents: integer("amount_cents").notNull(),
  currency: text("currency").$type<"EUR">().notNull().default("EUR"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const webhookInbox = pgTable("webhook_inbox", {
  id: text("id").primaryKey(),
  eventId: text("event_id").notNull().unique(),
  eventType: text("event_type").notNull(),
  providerReference: text("provider_reference").notNull(),
  sequestreId: text("sequestre_id").notNull(),
  payloadHash: text("payload_hash").notNull(),
  signatureStatus: text("signature_status")
    .$type<"VALID" | "INVALID">()
    .notNull(),
  processingStatus: text("processing_status")
    .$type<
      | "PENDING"
      | "UNMATCHED_QUARANTINED"
      | "PROCESSED"
      | "FAILED"
      | "DEAD_LETTER"
    >()
    .notNull()
    .default("PENDING"),
  environmentMode: text("environment_mode").notNull().default("simulated"),
  providerOccurredAt: timestamp("provider_occurred_at"),
  settlementValueDate: text("settlement_value_date"),
  quarantineReason: text("quarantine_reason"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  rawBody: text("raw_body").notNull(),
  signatureHeader: text("signature_header").notNull(),
  processedAt: timestamp("processed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const outboxEvents = pgTable("outbox_events", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id"),
  eventType: text("event_type").notNull(),
  payloadJson: jsonb("payload_json")
    .$type<Record<string, unknown>>()
    .notNull(),
  status: text("status")
    .$type<"PENDING" | "PROCESSED" | "FAILED" | "DEAD_LETTER">()
    .notNull()
    .default("PENDING"),
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at").notNull().defaultNow(),
  lastError: text("last_error"),
  processedAt: timestamp("processed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export interface DraftInvoiceLineItem {
  description: string;
  quantity: number;
  unitAmountCents: number;
  totalAmountCents: number;
}

export const draftInvoices = pgTable("draft_invoices", {
  id: text("id").primaryKey(),
  freelancerId: text("freelancer_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  sequestreId: text("sequestre_id")
    .notNull()
    .references(() => sequestres.id, { onDelete: "cascade" }),
  milestoneId: text("milestone_id").references(() => milestones.id, {
    onDelete: "set null",
  }),
  invoiceNumber: text("invoice_number").notNull(),
  issueDateIso: text("issue_date_iso").notNull(),
  dueDateIso: text("due_date_iso").notNull(),
  amountCents: integer("amount_cents").notNull(),
  currency: text("currency").$type<"EUR">().notNull().default("EUR"),
  lineItemsJson: jsonb("line_items_json")
    .$type<DraftInvoiceLineItem[]>()
    .notNull(),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const aiActions = pgTable("ai_actions", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  sequestreId: text("sequestre_id").references(() => sequestres.id, {
    onDelete: "cascade",
  }),
  jobType: text("job_type")
    .$type<"CONTRACT_RADAR" | "DUNNING_WRITER">()
    .notNull(),
  status: text("status").$type<AiJobStatus>().notNull(),
  inputHash: text("input_hash").notNull(),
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
  advisoryFeedback: text("advisory_feedback").$type<
    "USEFUL" | "NOT_USEFUL" | "DISMISSED" | null
  >(),
  decidedByUserId: text("decided_by_user_id"),
  decidedAt: timestamp("decided_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const notifications = pgTable("notifications", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  sequestreId: text("sequestre_id").references(() => sequestres.id, {
    onDelete: "cascade",
  }),
  recipientEmail: text("recipient_email").notNull(),
  category: text("category").notNull(),
  titleFr: text("title_fr").notNull(),
  titleEn: text("title_en").notNull(),
  bodyFr: text("body_fr").notNull(),
  bodyEn: text("body_en").notNull(),
  emailDeliveryStatus: text("email_delivery_status")
    .$type<
      "QUEUED" | "DELIVERED_LOCAL" | "DELIVERED_PROVIDER" | "FAILED"
    >()
    .notNull()
    .default("DELIVERED_LOCAL"),
  readAt: timestamp("read_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: text("id").primaryKey(),
  sequestreId: text("sequestre_id"),
  actorRole: text("actor_role")
    .$type<"FREELANCER" | "CLIENT" | "OPS" | "SYSTEM" | "PSP_WEBHOOK">()
    .notNull(),
  actorId: text("actor_id"),
  actorLabel: text("actor_label").notNull(),
  action: text("action").notNull(),
  summaryFr: text("summary_fr").notNull(),
  summaryEn: text("summary_en").notNull(),
  metadataJson: jsonb("metadata_json")
    .$type<Record<string, unknown>>()
    .notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const pilotSignups = pgTable("pilot_signups", {
  id: text("id").primaryKey(),
  fullName: text("full_name").notNull(),
  email: text("email").notNull(),
  activitySector: text("activity_sector").notNull(),
  annualBillingBand: text("annual_billing_band").notNull(),
  intendedProjectSummary: text("intended_project_summary").notNull(),
  consentGiven: boolean("consent_given").notNull(),
  acquisitionSource: text("acquisition_source").notNull(),
  locale: text("locale").$type<"fr" | "en">().notNull().default("fr"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const analyticsEvents = pgTable("analytics_events", {
  id: text("id").primaryKey(),
  eventName: text("event_name").notNull(),
  userId: text("user_id"),
  sequestreId: text("sequestre_id"),
  milestoneId: text("milestone_id"),
  propertiesJson: jsonb("properties_json")
    .$type<Record<string, string | number | boolean | null>>()
    .notNull(),
  occurredAt: timestamp("occurred_at").notNull().defaultNow(),
});

export * from "./stage2-schema";
