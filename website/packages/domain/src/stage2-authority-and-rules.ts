import { InvalidStateTransitionError } from "./state-machines";

// -----------------------------------------------------------------------------
// 1. Stage 2 Provider-Neutral, KYC, Storage Quarantine & Reconciliation States
// -----------------------------------------------------------------------------

export type PaymentRail =
  | "SIMULATED_CARD"
  | "SIMULATED_SEPA"
  | "CARD_CB"
  | "SEPA_CREDIT_TRANSFER"
  | "SEPA_DIRECT_DEBIT";

export type ProviderAttemptStatus =
  | "DISPATCH_PENDING"
  | "REQUIRES_ACTION"
  | "PROCESSING"
  | "SUCCEEDED"
  | "FAILED"
  | "UNKNOWN_OUTCOME"
  | "RECONCILIATION_REQUIRED";

const PROVIDER_ATTEMPT_TRANSITIONS: Record<
  ProviderAttemptStatus,
  readonly ProviderAttemptStatus[]
> = {
  DISPATCH_PENDING: [
    "REQUIRES_ACTION",
    "PROCESSING",
    "SUCCEEDED",
    "FAILED",
    "UNKNOWN_OUTCOME",
  ],
  REQUIRES_ACTION: [
    "PROCESSING",
    "SUCCEEDED",
    "FAILED",
    "UNKNOWN_OUTCOME",
    "RECONCILIATION_REQUIRED",
  ],
  PROCESSING: [
    "SUCCEEDED",
    "FAILED",
    "UNKNOWN_OUTCOME",
    "RECONCILIATION_REQUIRED",
  ],
  UNKNOWN_OUTCOME: ["PROCESSING", "SUCCEEDED", "FAILED", "RECONCILIATION_REQUIRED"],
  RECONCILIATION_REQUIRED: ["SUCCEEDED", "FAILED"],
  SUCCEEDED: [],
  FAILED: [],
};

export function assertValidProviderAttemptTransition(
  from: ProviderAttemptStatus,
  to: ProviderAttemptStatus,
  reason?: string
): void {
  if (from === to) return;
  const allowed = PROVIDER_ATTEMPT_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new InvalidStateTransitionError("ProviderAttempt", from, to, reason);
  }
}

export type ExtendedKycStatus =
  | "NOT_STARTED"
  | "REQUIRES_INPUT"
  | "PENDING"
  | "MANUAL_REVIEW"
  | "VERIFIED"
  | "REJECTED"
  | "RESTRICTED"
  | "SUSPENDED"
  | "PAYOUT_DISABLED";

const EXTENDED_KYC_TRANSITIONS: Record<
  ExtendedKycStatus,
  readonly ExtendedKycStatus[]
> = {
  NOT_STARTED: ["REQUIRES_INPUT", "PENDING", "VERIFIED", "REJECTED"],
  REQUIRES_INPUT: ["PENDING", "MANUAL_REVIEW", "VERIFIED", "REJECTED", "SUSPENDED"],
  PENDING: [
    "REQUIRES_INPUT",
    "MANUAL_REVIEW",
    "VERIFIED",
    "REJECTED",
    "RESTRICTED",
    "SUSPENDED",
  ],
  MANUAL_REVIEW: [
    "REQUIRES_INPUT",
    "VERIFIED",
    "REJECTED",
    "RESTRICTED",
    "SUSPENDED",
    "PAYOUT_DISABLED",
  ],
  VERIFIED: ["REQUIRES_INPUT", "RESTRICTED", "SUSPENDED", "PAYOUT_DISABLED"],
  RESTRICTED: ["REQUIRES_INPUT", "MANUAL_REVIEW", "VERIFIED", "SUSPENDED", "PAYOUT_DISABLED"],
  PAYOUT_DISABLED: ["MANUAL_REVIEW", "VERIFIED", "SUSPENDED"],
  SUSPENDED: ["MANUAL_REVIEW", "VERIFIED", "REJECTED"],
  REJECTED: ["REQUIRES_INPUT", "PENDING", "MANUAL_REVIEW"],
};

export function assertValidExtendedKycTransition(
  from: ExtendedKycStatus,
  to: ExtendedKycStatus,
  reason?: string
): void {
  if (from === to) return;
  const allowed = EXTENDED_KYC_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new InvalidStateTransitionError("KycVerification", from, to, reason);
  }
}

export interface KycCapabilityEvaluation {
  status: ExtendedKycStatus;
  canAcceptClientFunding: boolean;
  canReceiveFreelancerPayout: boolean;
  requiresOpsReviewQueue: boolean;
}

export function evaluateKycCapabilities(
  status: ExtendedKycStatus
): KycCapabilityEvaluation {
  switch (status) {
    case "VERIFIED":
      return {
        status,
        canAcceptClientFunding: true,
        canReceiveFreelancerPayout: true,
        requiresOpsReviewQueue: false,
      };
    case "PAYOUT_DISABLED":
    case "RESTRICTED":
      return {
        status,
        canAcceptClientFunding: false,
        canReceiveFreelancerPayout: false,
        requiresOpsReviewQueue: true,
      };
    case "MANUAL_REVIEW":
    case "SUSPENDED":
    case "REJECTED":
      return {
        status,
        canAcceptClientFunding: false,
        canReceiveFreelancerPayout: false,
        requiresOpsReviewQueue: true,
      };
    default:
      return {
        status,
        canAcceptClientFunding: false,
        canReceiveFreelancerPayout: false,
        requiresOpsReviewQueue: false,
      };
  }
}

export type StorageQuarantineStatus =
  | "UPLOADED"
  | "QUARANTINED_SCANNING"
  | "CLEAN"
  | "REJECTED";

const STORAGE_QUARANTINE_TRANSITIONS: Record<
  StorageQuarantineStatus,
  readonly StorageQuarantineStatus[]
> = {
  UPLOADED: ["QUARANTINED_SCANNING"],
  QUARANTINED_SCANNING: ["CLEAN", "REJECTED"],
  CLEAN: ["QUARANTINED_SCANNING", "REJECTED"],
  REJECTED: [],
};

export function assertValidStorageQuarantineTransition(
  from: StorageQuarantineStatus,
  to: StorageQuarantineStatus,
  reason?: string
): void {
  if (from === to) return;
  const allowed = STORAGE_QUARANTINE_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new InvalidStateTransitionError("StorageObject", from, to, reason);
  }
}

export function canAttachOrDownloadEvidence(
  status: StorageQuarantineStatus
): boolean {
  return status === "CLEAN";
}

export type WebhookInboxProcessingStatus =
  | "PENDING"
  | "UNMATCHED_QUARANTINED"
  | "PROCESSED"
  | "FAILED"
  | "DEAD_LETTER";

export type ReconciliationExceptionSeverity =
  | "LOW"
  | "MEDIUM"
  | "HIGH"
  | "CRITICAL";

export type ReconciliationExceptionStatus =
  | "OPEN"
  | "INVESTIGATING"
  | "RESOLVED_BY_COMPENSATING_ENTRY"
  | "FALSE_POSITIVE_APPROVED";

// -----------------------------------------------------------------------------
// 2. Staff RBAC, Step-Up Freshness & Maker/Checker Dual Control (Package 3)
// -----------------------------------------------------------------------------

export type StaffPermissionRole =
  | "SUPPORT_READ_ONLY"
  | "KYC_REVIEWER"
  | "DISPUTE_MEDIATOR"
  | "FINANCE_OPERATOR"
  | "FINANCE_APPROVER"
  | "SECURITY_ADMIN"
  | "BREAK_GLASS";

export type SensitiveOpsAction =
  | "READ_DISPUTE_EVIDENCE"
  | "UPDATE_DISPUTE_NOTE"
  | "RESOLVE_DISPUTE_NO_MONEY"
  | "RESOLVE_DISPUTE_WITH_MONEY"
  | "REVIEW_KYC_EXCEPTION"
  | "RETRY_PROVIDER_DISPATCH"
  | "REPLAY_WEBHOOK"
  | "RUN_RECONCILIATION"
  | "POST_COMPENSATING_JOURNAL"
  | "APPROVE_MAKER_CHECKER"
  | "TOGGLE_EMERGENCY_STOP"
  | "MANAGE_QUARANTINE_FILE"
  | "REVIEW_AI_SAMPLING"
  | "TOGGLE_AI_KILL_SWITCH"
  | "EXPORT_AUDIT_PACKAGE"
  | "BREAK_GLASS_OVERRIDE";

export type AuthenticationStrength =
  | "SESSION_ONLY"
  | "WEBAUTHN_MFA"
  | "RECOVERY_CODE_MFA";

export interface ActorAuthContext {
  userId: string;
  userRole: "FREELANCER" | "OPS";
  staffRoles: readonly StaffPermissionRole[];
  authStrength: AuthenticationStrength;
  mfaVerifiedAtMs: number | null;
  sessionIssuedAtMs: number;
}

export const STEP_UP_FRESHNESS_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
export const MAKER_CHECKER_DEFAULT_THRESHOLD_CENTS = 100_000; // €1,000.00 substrate threshold

const ACTION_ALLOWED_ROLES: Record<
  SensitiveOpsAction,
  readonly StaffPermissionRole[]
> = {
  READ_DISPUTE_EVIDENCE: [
    "SUPPORT_READ_ONLY",
    "DISPUTE_MEDIATOR",
    "FINANCE_OPERATOR",
    "FINANCE_APPROVER",
    "SECURITY_ADMIN",
    "BREAK_GLASS",
  ],
  UPDATE_DISPUTE_NOTE: ["DISPUTE_MEDIATOR", "FINANCE_APPROVER", "BREAK_GLASS"],
  RESOLVE_DISPUTE_NO_MONEY: ["DISPUTE_MEDIATOR", "FINANCE_APPROVER", "BREAK_GLASS"],
  RESOLVE_DISPUTE_WITH_MONEY: ["DISPUTE_MEDIATOR", "FINANCE_APPROVER", "BREAK_GLASS"],
  REVIEW_KYC_EXCEPTION: ["KYC_REVIEWER", "SECURITY_ADMIN", "BREAK_GLASS"],
  RETRY_PROVIDER_DISPATCH: ["FINANCE_OPERATOR", "FINANCE_APPROVER", "BREAK_GLASS"],
  REPLAY_WEBHOOK: ["FINANCE_OPERATOR", "FINANCE_APPROVER", "BREAK_GLASS"],
  RUN_RECONCILIATION: ["FINANCE_OPERATOR", "FINANCE_APPROVER", "BREAK_GLASS"],
  POST_COMPENSATING_JOURNAL: ["FINANCE_OPERATOR", "FINANCE_APPROVER", "BREAK_GLASS"],
  APPROVE_MAKER_CHECKER: ["FINANCE_APPROVER", "SECURITY_ADMIN", "BREAK_GLASS"],
  TOGGLE_EMERGENCY_STOP: ["FINANCE_APPROVER", "SECURITY_ADMIN", "BREAK_GLASS"],
  MANAGE_QUARANTINE_FILE: ["SECURITY_ADMIN", "BREAK_GLASS"],
  REVIEW_AI_SAMPLING: ["SUPPORT_READ_ONLY", "DISPUTE_MEDIATOR", "SECURITY_ADMIN", "BREAK_GLASS"],
  TOGGLE_AI_KILL_SWITCH: ["SECURITY_ADMIN", "BREAK_GLASS"],
  EXPORT_AUDIT_PACKAGE: ["FINANCE_APPROVER", "SECURITY_ADMIN", "BREAK_GLASS"],
  BREAK_GLASS_OVERRIDE: ["BREAK_GLASS"],
};

const ACTIONS_REQUIRING_FRESH_STEP_UP = new Set<SensitiveOpsAction>([
  "RESOLVE_DISPUTE_WITH_MONEY",
  "RETRY_PROVIDER_DISPATCH",
  "POST_COMPENSATING_JOURNAL",
  "APPROVE_MAKER_CHECKER",
  "TOGGLE_EMERGENCY_STOP",
  "EXPORT_AUDIT_PACKAGE",
  "BREAK_GLASS_OVERRIDE",
]);

export class StepUpAuthenticationRequiredError extends Error {
  constructor(action: string) {
    super(
      `Fresh phishing-resistant MFA step-up required for "${action}" (client booleans are never accepted as proof)`
    );
    this.name = "StepUpAuthenticationRequiredError";
  }
}

export class DualControlMakerCheckerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DualControlMakerCheckerError";
  }
}

export function assertStaffActionAuthorized(
  ctx: ActorAuthContext,
  action: SensitiveOpsAction,
  options?: {
    requireStepUp?: boolean;
    nowMs?: number;
  }
): void {
  if (ctx.userRole !== "OPS") {
    throw new Error(`Action "${action}" requires OPS userRole`);
  }

  const allowedRoles = ACTION_ALLOWED_ROLES[action];
  const hasRole = ctx.staffRoles.some((r) => allowedRoles.includes(r));
  if (!hasRole) {
    throw new Error(
      `Insufficient staff role for "${action}". Required one of: ${allowedRoles.join(", ")}`
    );
  }

  const mustStepUp =
    (options?.requireStepUp ?? false) || ACTIONS_REQUIRING_FRESH_STEP_UP.has(action);
  if (mustStepUp) {
    const nowMs = options?.nowMs ?? Date.now();
    if (
      ctx.authStrength === "SESSION_ONLY" ||
      ctx.mfaVerifiedAtMs === null ||
      nowMs - ctx.mfaVerifiedAtMs > STEP_UP_FRESHNESS_WINDOW_MS
    ) {
      throw new StepUpAuthenticationRequiredError(action);
    }
  }
}

export function assertMakerCheckerSeparation(params: {
  makerUserId: string;
  checkerUserId: string;
}): void {
  if (!params.makerUserId || !params.checkerUserId) {
    throw new DualControlMakerCheckerError(
      "Both makerUserId and checkerUserId are required for dual-control approval"
    );
  }
  if (params.makerUserId === params.checkerUserId) {
    throw new DualControlMakerCheckerError(
      "Dual-control violation: the same actor cannot approve their own controlled action"
    );
  }
}

// -----------------------------------------------------------------------------
// 3. Deterministic Legal Rules Engine for Late Payment & Mise en Demeure
// -----------------------------------------------------------------------------

export const STATUTORY_RECOVERY_INDEMNITY_CENTS = 4_000; // €40.00 (Art. L. 441-10 / D. 441-5 C. com.)
/**
 * Semester-indexed ECB Main Refinancing Operations (MRO) reference rates in bps,
 * per Art. L. 441-10 C. com. (rate in force on Jan 1 for H1 and July 1 for H2):
 * - H2 2026 (rate in force 2026-07-01): 2.40% -> 12.40% default annual penalty rate
 * - H1 2027 (ECB hike to 2.90% effective 2026-12-23, in force 2027-01-01): 2.90% -> 12.90%
 */
export const ECB_MRO_SEMESTER_RATES_BPS = {
  "2026-H1": 215,
  "2026-H2": 240,
  "2027-H1": 290,
} as const;
export const DEFAULT_BCE_REFINANCING_RATE_BPS =
  ECB_MRO_SEMESTER_RATES_BPS["2026-H2"]; // 2.40% H2 2026 statutory baseline (never LLM-invented)
export const STATUTORY_MARGIN_ABOVE_BCE_BPS = 1_000; // +10 percentage points
export const STATUTORY_B2B_LEGAL_FLOOR_H2_2026_BPS = 825; // 3 x 2.75% legal interest rate (H2 2026)

/**
 * Resolves the applicable French statutory ECB MRO refinancing rate (Art. L. 441-10 C. com.)
 * for the semester containing `calculationDateIso`.
 */
export function resolveStatutoryBceRefinancingRateBps(
  calculationDateIso: string
): number {
  const year = Number.parseInt(calculationDateIso.slice(0, 4), 10);
  const month = Number.parseInt(calculationDateIso.slice(5, 7), 10);
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    return DEFAULT_BCE_REFINANCING_RATE_BPS;
  }
  const semesterKey = `${year}-${month <= 6 ? "H1" : "H2"}` as keyof typeof ECB_MRO_SEMESTER_RATES_BPS;
  if (semesterKey in ECB_MRO_SEMESTER_RATES_BPS) {
    return ECB_MRO_SEMESTER_RATES_BPS[semesterKey];
  }
  if (year >= 2027) {
    return ECB_MRO_SEMESTER_RATES_BPS["2027-H1"];
  }
  return DEFAULT_BCE_REFINANCING_RATE_BPS;
}

export interface StatutoryLatePaymentInput {
  principalDueCents: number;
  dueDateIso: string;
  calculationDateIso: string;
  bceRefinancingRateBps?: number;
}

export interface StatutoryLatePaymentCalculation {
  principalDueCents: number;
  daysOverdue: number;
  isOverdue: boolean;
  bceRefinancingRateBps: number;
  appliedAnnualPenaltyRateBps: number;
  fixedRecoveryIndemnityCents: number;
  lateInterestCents: number;
  totalClaimableCents: number;
  legalBasisReference: "FR-CCOM-L441-10";
}

/**
 * Pure deterministic calculation of French B2B late-payment indemnity (€40) and
 * statutory late-payment interest (BCE rate + 10 percentage points pro rata temporis).
 * The LLM never computes these numbers.
 */
export function calculateStatutoryLatePaymentFigures(
  input: StatutoryLatePaymentInput
): StatutoryLatePaymentCalculation {
  if (!Number.isInteger(input.principalDueCents) || input.principalDueCents <= 0) {
    throw new Error("principalDueCents must be a positive integer in cents");
  }

  const dueMs = Date.parse(`${input.dueDateIso.slice(0, 10)}T00:00:00.000Z`);
  const calcMs = Date.parse(
    `${input.calculationDateIso.slice(0, 10)}T00:00:00.000Z`
  );
  if (!Number.isFinite(dueMs) || !Number.isFinite(calcMs)) {
    throw new Error("Invalid ISO date supplied to calculateStatutoryLatePaymentFigures");
  }

  const rawDays = Math.floor((calcMs - dueMs) / (24 * 60 * 60 * 1000));
  const daysOverdue = Math.max(0, rawDays);
  const isOverdue = daysOverdue > 0;
  const bceRate =
    input.bceRefinancingRateBps ??
    resolveStatutoryBceRefinancingRateBps(input.calculationDateIso);
  const appliedAnnualPenaltyRateBps = bceRate + STATUTORY_MARGIN_ABOVE_BCE_BPS;

  if (!isOverdue) {
    return {
      principalDueCents: input.principalDueCents,
      daysOverdue: 0,
      isOverdue: false,
      bceRefinancingRateBps: bceRate,
      appliedAnnualPenaltyRateBps,
      fixedRecoveryIndemnityCents: 0,
      lateInterestCents: 0,
      totalClaimableCents: input.principalDueCents,
      legalBasisReference: "FR-CCOM-L441-10",
    };
  }

  const lateInterestCents = Math.round(
    (input.principalDueCents * appliedAnnualPenaltyRateBps * daysOverdue) /
      (10_000 * 365)
  );

  return {
    principalDueCents: input.principalDueCents,
    daysOverdue,
    isOverdue: true,
    bceRefinancingRateBps: bceRate,
    appliedAnnualPenaltyRateBps,
    fixedRecoveryIndemnityCents: STATUTORY_RECOVERY_INDEMNITY_CENTS,
    lateInterestCents,
    totalClaimableCents:
      input.principalDueCents + STATUTORY_RECOVERY_INDEMNITY_CENTS + lateInterestCents,
    legalBasisReference: "FR-CCOM-L441-10",
  };
}

// -----------------------------------------------------------------------------
// 4. Deterministic Payment Intent Request Fingerprint Payload Builder
// -----------------------------------------------------------------------------

export interface PaymentIntentFingerprintBinding {
  sequestreId: string;
  agreementVersion: number;
  payerIdentifier: string;
  rail: PaymentRail;
  allocations: ReadonlyArray<{ milestoneId: string; amountCents: number }>;
  amountCents: number;
  currency: "EUR";
  feeQuoteId: string | null;
  returnNonce: string | null;
  actorId: string;
}

export function serializeCanonicalIntentFingerprintInput(
  binding: PaymentIntentFingerprintBinding
): string {
  const sortedAllocations = [...binding.allocations]
    .sort((a, b) => a.milestoneId.localeCompare(b.milestoneId))
    .map((a) => `${a.milestoneId}:${a.amountCents}`)
    .join(",");

  return [
    `seq=${binding.sequestreId}`,
    `ver=${binding.agreementVersion}`,
    `payer=${binding.payerIdentifier.trim().toLowerCase()}`,
    `rail=${binding.rail}`,
    `alloc=[${sortedAllocations}]`,
    `amt=${binding.amountCents}`,
    `cur=${binding.currency}`,
    `fee=${binding.feeQuoteId ?? "none"}`,
    `ret=${binding.returnNonce ?? "none"}`,
    `actor=${binding.actorId}`,
  ].join("|");
}
