export type SequestreStatus =
  | "DRAFT"
  | "AWAITING_ACCEPTANCE"
  | "ACTIVE"
  | "COMPLETED"
  | "CANCELLED"
  | "EXPIRED"
  | "REFUNDED";

export type FundingProjection = "UNFUNDED" | "PARTIALLY_FUNDED" | "FULLY_FUNDED";

export type MilestoneStatus =
  | "PENDING_FUNDING"
  | "PARTIALLY_FUNDED"
  | "FUNDED"
  | "SUBMITTED"
  | "CHANGES_REQUESTED"
  | "APPROVED"
  | "RELEASE_PENDING"
  | "RELEASED"
  | "REFUND_PENDING"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED"
  | "CANCELLED";

export type PaymentStatus =
  | "CREATED"
  | "PENDING"
  | "SUCCEEDED"
  | "FAILED"
  | "CANCELLED"
  | "EXPIRED"
  | "REFUND_PENDING"
  | "PARTIALLY_REFUNDED"
  | "REFUNDED";

export type DisputeStatus =
  | "OPENED"
  | "UNDER_REVIEW"
  | "AWAITING_INFO"
  | "RESOLVED"
  | "CLOSED";

export type DisputeResolutionOutcome =
  | "RESUME_DELIVERY"
  | "RELEASE_PRINCIPAL"
  | "REFUND_ALL"
  | "SPLIT_REFUND_RELEASE"
  | "CLOSE_WITHOUT_MOVEMENT";

export type AiJobStatus =
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED_ADVISORY"
  | "NEEDS_REVIEW"
  | "APPROVED"
  | "EDITED"
  | "REJECTED"
  | "FAILED"
  | "UNAVAILABLE";

export type KycStatus = "NOT_STARTED" | "PENDING" | "VERIFIED" | "REJECTED";

export class InvalidStateTransitionError extends Error {
  public readonly entityType: string;
  public readonly fromState: string;
  public readonly toState: string;
  public readonly reason?: string;

  constructor(
    entityType: string,
    fromState: string,
    toState: string,
    reason?: string
  ) {
    super(
      `Invalid ${entityType} transition from "${fromState}" to "${toState}"${
        reason ? `: ${reason}` : ""
      }`
    );
    this.name = "InvalidStateTransitionError";
    this.entityType = entityType;
    this.fromState = fromState;
    this.toState = toState;
    this.reason = reason;
  }
}

const SEQUESTRE_TRANSITIONS: Record<SequestreStatus, readonly SequestreStatus[]> = {
  DRAFT: ["AWAITING_ACCEPTANCE", "CANCELLED"],
  AWAITING_ACCEPTANCE: ["ACTIVE", "DRAFT", "CANCELLED", "EXPIRED"],
  ACTIVE: ["AWAITING_ACCEPTANCE", "COMPLETED", "CANCELLED", "REFUNDED"],
  COMPLETED: [],
  CANCELLED: [],
  EXPIRED: ["AWAITING_ACCEPTANCE", "CANCELLED"],
  REFUNDED: [],
};

const MILESTONE_TRANSITIONS: Record<MilestoneStatus, readonly MilestoneStatus[]> = {
  PENDING_FUNDING: ["PARTIALLY_FUNDED", "FUNDED", "CANCELLED"],
  PARTIALLY_FUNDED: ["FUNDED", "REFUND_PENDING", "CANCELLED"],
  FUNDED: ["SUBMITTED", "CHANGES_REQUESTED", "REFUND_PENDING", "RELEASE_PENDING", "CANCELLED"],
  SUBMITTED: ["APPROVED", "CHANGES_REQUESTED", "RELEASE_PENDING", "REFUND_PENDING"],
  CHANGES_REQUESTED: ["SUBMITTED", "REFUND_PENDING", "RELEASE_PENDING", "FUNDED"],
  APPROVED: ["RELEASE_PENDING", "REFUND_PENDING"],
  RELEASE_PENDING: ["RELEASED", "PARTIALLY_REFUNDED", "APPROVED", "SUBMITTED", "FUNDED"],
  RELEASED: [],
  REFUND_PENDING: [
    "REFUNDED",
    "PARTIALLY_REFUNDED",
    "FUNDED",
    "SUBMITTED",
    "CHANGES_REQUESTED",
  ],
  PARTIALLY_REFUNDED: ["RELEASE_PENDING", "RELEASED"],
  REFUNDED: [],
  CANCELLED: [],
};

const PAYMENT_TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  CREATED: ["PENDING", "SUCCEEDED", "FAILED", "CANCELLED", "EXPIRED"],
  PENDING: ["SUCCEEDED", "FAILED", "CANCELLED", "EXPIRED"],
  SUCCEEDED: ["REFUND_PENDING", "PARTIALLY_REFUNDED", "REFUNDED"],
  FAILED: ["PENDING", "CREATED"],
  CANCELLED: [],
  EXPIRED: ["CREATED", "PENDING"],
  REFUND_PENDING: ["PARTIALLY_REFUNDED", "REFUNDED", "SUCCEEDED"],
  PARTIALLY_REFUNDED: ["REFUND_PENDING", "REFUNDED"],
  REFUNDED: [],
};

const DISPUTE_TRANSITIONS: Record<DisputeStatus, readonly DisputeStatus[]> = {
  OPENED: ["UNDER_REVIEW", "AWAITING_INFO", "RESOLVED", "CLOSED"],
  UNDER_REVIEW: ["AWAITING_INFO", "RESOLVED", "CLOSED"],
  AWAITING_INFO: ["UNDER_REVIEW", "RESOLVED", "CLOSED"],
  RESOLVED: ["CLOSED"],
  CLOSED: [],
};

const AI_JOB_TRANSITIONS: Record<AiJobStatus, readonly AiJobStatus[]> = {
  QUEUED: ["RUNNING", "FAILED", "UNAVAILABLE"],
  RUNNING: ["COMPLETED_ADVISORY", "NEEDS_REVIEW", "FAILED", "UNAVAILABLE"],
  COMPLETED_ADVISORY: [],
  NEEDS_REVIEW: ["APPROVED", "EDITED", "REJECTED"],
  APPROVED: [],
  EDITED: [],
  REJECTED: [],
  FAILED: ["QUEUED", "RUNNING"],
  UNAVAILABLE: ["QUEUED", "RUNNING"],
};

export function assertValidSequestreTransition(
  from: SequestreStatus,
  to: SequestreStatus,
  reason?: string
): void {
  if (from === to) return;
  const allowed = SEQUESTRE_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new InvalidStateTransitionError("Sequestre", from, to, reason);
  }
}

export function assertValidMilestoneTransition(
  from: MilestoneStatus,
  to: MilestoneStatus,
  reason?: string
): void {
  if (from === to) return;
  const allowed = MILESTONE_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new InvalidStateTransitionError("Milestone", from, to, reason);
  }
}

export function assertValidPaymentTransition(
  from: PaymentStatus,
  to: PaymentStatus,
  reason?: string
): void {
  if (from === to) return;
  const allowed = PAYMENT_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new InvalidStateTransitionError("Payment", from, to, reason);
  }
}

export function assertValidDisputeTransition(
  from: DisputeStatus,
  to: DisputeStatus,
  reason?: string
): void {
  if (from === to) return;
  const allowed = DISPUTE_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new InvalidStateTransitionError("Dispute", from, to, reason);
  }
}

export function assertValidAiJobTransition(
  from: AiJobStatus,
  to: AiJobStatus,
  reason?: string
): void {
  if (from === to) return;
  const allowed = AI_JOB_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new InvalidStateTransitionError("AiJob", from, to, reason);
  }
}

export interface DisputeStateContext {
  id: string;
  milestoneId: string;
  status: DisputeStatus;
  priorMilestoneState: MilestoneStatus;
}

/**
 * Derives whether a milestone or séquestre has an active open dispute.
 * `disputed` is a derived badge while a dispute is OPENED, UNDER_REVIEW, or AWAITING_INFO,
 * never a hidden mutated flag.
 */
export function isDisputeOpenStatus(status: DisputeStatus): boolean {
  return (
    status === "OPENED" ||
    status === "UNDER_REVIEW" ||
    status === "AWAITING_INFO"
  );
}

export function deriveMilestoneDisputedBadge(
  milestoneId: string,
  disputes: readonly Pick<DisputeStateContext, "milestoneId" | "status">[]
): boolean {
  return disputes.some(
    (d) => d.milestoneId === milestoneId && isDisputeOpenStatus(d.status)
  );
}

export function deriveSequestreDisputedBadge(
  disputes: readonly Pick<DisputeStateContext, "status">[]
): boolean {
  return disputes.some((d) => isDisputeOpenStatus(d.status));
}

export interface ResolutionValidationInput {
  outcome: DisputeResolutionOutcome;
  priorMilestoneState: MilestoneStatus;
  securedUnreleasedCents: number;
  releaseAmountCents?: number;
  refundAmountCents?: number;
  explanation: string;
  moveToChangesRequested?: boolean;
}

export interface ResolutionPlan {
  outcome: DisputeResolutionOutcome;
  requiresProviderRelease: boolean;
  requiresProviderRefund: boolean;
  releaseAmountCents: number;
  refundAmountCents: number;
  immediateMilestoneState: MilestoneStatus;
  targetMilestoneStateAfterConfirmation: MilestoneStatus;
}

/**
 * Validates and builds an explicit human dispute resolution plan according to Section 6.6:
 * 1. RESUME_DELIVERY: no money movement; restore prior state or move to CHANGES_REQUESTED
 * 2. RELEASE_PRINCIPAL: create release instruction -> wait for confirmation -> RELEASED
 * 3. REFUND_ALL: create refund instruction -> wait for confirmation -> REFUNDED
 * 4. SPLIT_REFUND_RELEASE: integer-cent refund + release = secured unreleased principal
 * 5. CLOSE_WITHOUT_MOVEMENT: restore prior state and record why no financial action was taken
 */
export function buildDisputeResolutionPlan(
  input: ResolutionValidationInput
): ResolutionPlan {
  const explanation = input.explanation.trim();
  if (!explanation) {
    throw new Error("A human resolution explanation is required");
  }

  const { outcome, priorMilestoneState, securedUnreleasedCents } = input;

  switch (outcome) {
    case "RESUME_DELIVERY": {
      const nextState: MilestoneStatus = input.moveToChangesRequested
        ? "CHANGES_REQUESTED"
        : priorMilestoneState;
      return {
        outcome,
        requiresProviderRelease: false,
        requiresProviderRefund: false,
        releaseAmountCents: 0,
        refundAmountCents: 0,
        immediateMilestoneState: nextState,
        targetMilestoneStateAfterConfirmation: nextState,
      };
    }

    case "CLOSE_WITHOUT_MOVEMENT": {
      return {
        outcome,
        requiresProviderRelease: false,
        requiresProviderRefund: false,
        releaseAmountCents: 0,
        refundAmountCents: 0,
        immediateMilestoneState: priorMilestoneState,
        targetMilestoneStateAfterConfirmation: priorMilestoneState,
      };
    }

    case "RELEASE_PRINCIPAL": {
      if (securedUnreleasedCents <= 0) {
        throw new Error(
          "Cannot release principal: milestone has no secured unreleased principal"
        );
      }
      return {
        outcome,
        requiresProviderRelease: true,
        requiresProviderRefund: false,
        releaseAmountCents: securedUnreleasedCents,
        refundAmountCents: 0,
        immediateMilestoneState: "RELEASE_PENDING",
        targetMilestoneStateAfterConfirmation: "RELEASED",
      };
    }

    case "REFUND_ALL": {
      if (securedUnreleasedCents <= 0) {
        throw new Error(
          "Cannot refund principal: milestone has no secured unreleased principal"
        );
      }
      return {
        outcome,
        requiresProviderRelease: false,
        requiresProviderRefund: true,
        releaseAmountCents: 0,
        refundAmountCents: securedUnreleasedCents,
        immediateMilestoneState: "REFUND_PENDING",
        targetMilestoneStateAfterConfirmation: "REFUNDED",
      };
    }

    case "SPLIT_REFUND_RELEASE": {
      const releaseAmount = input.releaseAmountCents ?? 0;
      const refundAmount = input.refundAmountCents ?? 0;
      if (
        !Number.isInteger(releaseAmount) ||
        !Number.isInteger(refundAmount) ||
        releaseAmount <= 0 ||
        refundAmount <= 0
      ) {
        throw new Error(
          "Split refund/release requires positive integer-cent amounts for both release and refund"
        );
      }
      if (releaseAmount + refundAmount !== securedUnreleasedCents) {
        throw new Error(
          `Split refund (${refundAmount}) + release (${releaseAmount}) must equal exact secured unreleased principal (${securedUnreleasedCents})`
        );
      }
      return {
        outcome,
        requiresProviderRelease: true,
        requiresProviderRefund: true,
        releaseAmountCents: releaseAmount,
        refundAmountCents: refundAmount,
        immediateMilestoneState: "REFUND_PENDING",
        targetMilestoneStateAfterConfirmation: "PARTIALLY_REFUNDED",
      };
    }

    default:
      throw new Error(`Unsupported resolution outcome: ${String(outcome)}`);
  }
}
