import {
  type FundingProjection,
  type MilestoneStatus,
  type SequestreStatus,
} from "./state-machines";

export type FundingMode = "ACOMPTE_30" | "FULL_AMOUNT";

export interface MilestoneFundingState {
  id: string;
  orderIndex: number;
  label: string;
  amountCents: number;
  fundedCents: number;
  releasedCents: number;
  refundedCents: number;
  status: MilestoneStatus;
}

export interface MilestoneAllocationRecord {
  milestoneId: string;
  orderIndex: number;
  allocatedCents: number;
  previousFundedCents: number;
  newFundedCents: number;
  previousStatus: MilestoneStatus;
  newStatus: MilestoneStatus;
}

export interface TrancheAllocationResult {
  trancheAmountCents: number;
  totalAllocatedCents: number;
  allocations: MilestoneAllocationRecord[];
  updatedMilestones: MilestoneFundingState[];
  fundingProjection: FundingProjection;
}

export interface NextFundingRequest {
  type: "INITIAL_ACOMPTE" | "FULL_FUNDING" | "MILESTONE_TOP_UP";
  amountCents: number;
  targetMilestoneId: string | null;
  targetMilestoneLabel: string | null;
  targetMilestoneOrderIndex: number | null;
  explanationFr: string;
  explanationEn: string;
}

/**
 * Generates the optional 30/40/30 milestone template in integer cents.
 * Any rounding remainder is assigned to the final milestone so the sum equals totalAmountCents.
 */
export function buildDefault304030Template(totalAmountCents: number): [number, number, number] {
  if (!Number.isInteger(totalAmountCents) || totalAmountCents < 3) {
    throw new Error("totalAmountCents must be an integer >= 3");
  }
  const m1 = Math.round((totalAmountCents * 3000) / 10_000);
  const m2 = Math.round((totalAmountCents * 4000) / 10_000);
  const m3 = totalAmountCents - m1 - m2;
  return [m1, m2, m3];
}

/**
 * Validates that milestone amounts are positive integers summing exactly to totalAmountCents.
 */
export function validateMilestoneAmounts(
  totalAmountCents: number,
  milestoneAmountsCents: readonly number[]
): void {
  if (!Number.isInteger(totalAmountCents) || totalAmountCents <= 0) {
    throw new Error("Project total amount must be a positive integer in cents");
  }
  if (milestoneAmountsCents.length === 0) {
    throw new Error("At least one milestone is required");
  }
  let sum = 0;
  for (let i = 0; i < milestoneAmountsCents.length; i++) {
    const amt = milestoneAmountsCents[i];
    if (amt === undefined || !Number.isInteger(amt) || amt <= 0) {
      throw new Error(`Milestone ${i + 1} amount must be a positive integer in cents`);
    }
    sum += amt;
  }
  if (sum !== totalAmountCents) {
    throw new Error(
      `Milestone sum (${sum} cents) must equal project total (${totalAmountCents} cents) exactly`
    );
  }
}

/**
 * Computes the initial funding tranche in integer cents.
 */
export function calculateInitialTrancheCents(
  totalAmountCents: number,
  fundingMode: FundingMode,
  customDepositBps?: number
): number {
  if (!Number.isInteger(totalAmountCents) || totalAmountCents <= 0) {
    throw new Error("totalAmountCents must be a positive integer");
  }
  if (fundingMode === "FULL_AMOUNT") {
    return totalAmountCents;
  }
  const bps = customDepositBps ?? 3000;
  if (!Number.isInteger(bps) || bps <= 0 || bps > 10_000) {
    throw new Error("Deposit basis points must be an integer between 1 and 10000");
  }
  const tranche = Math.round((totalAmountCents * bps) / 10_000);
  return Math.max(1, Math.min(totalAmountCents, tranche));
}

/**
 * Derives `UNFUNDED`, `PARTIALLY_FUNDED`, or `FULLY_FUNDED` across milestone funding states.
 */
export function deriveFundingProjection(
  totalAmountCents: number,
  milestones: readonly Pick<MilestoneFundingState, "fundedCents">[]
): FundingProjection {
  const totalFunded = milestones.reduce((acc, m) => acc + m.fundedCents, 0);
  if (totalFunded <= 0) {
    return "UNFUNDED";
  }
  if (totalFunded >= totalAmountCents) {
    return "FULLY_FUNDED";
  }
  return "PARTIALLY_FUNDED";
}

/**
 * Allocates a confirmed funding tranche to milestones in display order (orderIndex ascending)
 * until the tranche is exhausted. Preserves exact integer-cent arithmetic.
 */
export function allocateFundingTrancheToMilestones(
  totalAmountCents: number,
  trancheAmountCents: number,
  milestones: readonly MilestoneFundingState[]
): TrancheAllocationResult {
  if (!Number.isInteger(trancheAmountCents) || trancheAmountCents <= 0) {
    throw new Error("trancheAmountCents must be a positive integer");
  }

  const sorted = [...milestones].sort((a, b) => a.orderIndex - b.orderIndex);
  const totalUnfunded = sorted.reduce(
    (acc, m) => acc + Math.max(0, m.amountCents - m.fundedCents),
    0
  );

  if (trancheAmountCents > totalUnfunded) {
    throw new Error(
      `Funding tranche (${trancheAmountCents} cents) exceeds remaining unfunded project principal (${totalUnfunded} cents)`
    );
  }

  let remainingTranche = trancheAmountCents;
  const allocations: MilestoneAllocationRecord[] = [];
  const updatedMilestones: MilestoneFundingState[] = [];

  for (const milestone of sorted) {
    const unfunded = milestone.amountCents - milestone.fundedCents;
    if (remainingTranche > 0 && unfunded > 0) {
      const allocatedCents = Math.min(unfunded, remainingTranche);
      remainingTranche -= allocatedCents;
      const newFundedCents = milestone.fundedCents + allocatedCents;

      let newStatus: MilestoneStatus = milestone.status;
      if (
        milestone.status === "PENDING_FUNDING" ||
        milestone.status === "PARTIALLY_FUNDED"
      ) {
        newStatus =
          newFundedCents === milestone.amountCents ? "FUNDED" : "PARTIALLY_FUNDED";
      }

      allocations.push({
        milestoneId: milestone.id,
        orderIndex: milestone.orderIndex,
        allocatedCents,
        previousFundedCents: milestone.fundedCents,
        newFundedCents,
        previousStatus: milestone.status,
        newStatus,
      });

      updatedMilestones.push({
        ...milestone,
        fundedCents: newFundedCents,
        status: newStatus,
      });
    } else {
      updatedMilestones.push({ ...milestone });
    }
  }

  const totalAllocatedCents = allocations.reduce(
    (acc, a) => acc + a.allocatedCents,
    0
  );

  if (totalAllocatedCents !== trancheAmountCents) {
    throw new Error(
      `Allocation invariant violation: allocated ${totalAllocatedCents} != tranche ${trancheAmountCents}`
    );
  }

  const fundingProjection = deriveFundingProjection(
    totalAmountCents,
    updatedMilestones
  );

  return {
    trancheAmountCents,
    totalAllocatedCents,
    allocations,
    updatedMilestones,
    fundingProjection,
  };
}

/**
 * Computes the next funding request according to Section 6.2:
 * - In FULL_AMOUNT mode: 100% upfront before work starts.
 * - In ACOMPTE_30 mode: initial tranche is 30% of total agreement principal.
 *   After the initial acompte is funded, generates a client funding request for the
 *   exact unfunded principal of the next unfunded/partially-funded milestone in display order.
 */
export function computeNextFundingRequest(params: {
  totalAmountCents: number;
  fundingMode: FundingMode;
  depositBps?: number;
  milestones: readonly MilestoneFundingState[];
}): NextFundingRequest | null {
  const { totalAmountCents, fundingMode, depositBps, milestones } = params;
  const sorted = [...milestones].sort((a, b) => a.orderIndex - b.orderIndex);
  const totalFunded = sorted.reduce((acc, m) => acc + m.fundedCents, 0);

  if (totalFunded >= totalAmountCents) {
    return null;
  }

  if (fundingMode === "FULL_AMOUNT") {
    const remaining = totalAmountCents - totalFunded;
    return {
      type: "FULL_FUNDING",
      amountCents: remaining,
      targetMilestoneId: sorted[0]?.id ?? null,
      targetMilestoneLabel: sorted[0]?.label ?? null,
      targetMilestoneOrderIndex: sorted[0]?.orderIndex ?? null,
      explanationFr:
        "Financement intégral (100 %) requis pour sécuriser l'ensemble des jalons avant le démarrage.",
      explanationEn:
        "Full upfront funding (100%) required to secure all milestones before work starts.",
    };
  }

  const initialTranche = calculateInitialTrancheCents(
    totalAmountCents,
    fundingMode,
    depositBps
  );

  if (totalFunded < initialTranche) {
    const neededForAcompte = initialTranche - totalFunded;
    const firstUnfunded = sorted.find((m) => m.fundedCents < m.amountCents);
    return {
      type: "INITIAL_ACOMPTE",
      amountCents: neededForAcompte,
      targetMilestoneId: firstUnfunded?.id ?? null,
      targetMilestoneLabel: firstUnfunded?.label ?? null,
      targetMilestoneOrderIndex: firstUnfunded?.orderIndex ?? null,
      explanationFr: `Acompte initial (${((depositBps ?? 3000) / 100).toFixed(
        0
      )} %) alloué par ordre de jalon.`,
      explanationEn: `Initial deposit (${((depositBps ?? 3000) / 100).toFixed(
        0
      )}%) allocated to milestones in display order.`,
    };
  }

  // Initial acompte has been satisfied -> request exact unfunded principal of the next milestone
  const nextMilestone = sorted.find((m) => m.fundedCents < m.amountCents);
  if (!nextMilestone) {
    return null;
  }

  const unfundedMilestoneCents =
    nextMilestone.amountCents - nextMilestone.fundedCents;

  return {
    type: "MILESTONE_TOP_UP",
    amountCents: unfundedMilestoneCents,
    targetMilestoneId: nextMilestone.id,
    targetMilestoneLabel: nextMilestone.label,
    targetMilestoneOrderIndex: nextMilestone.orderIndex,
    explanationFr: `Complément de séquestre requis pour protéger intégralement le jalon ${nextMilestone.orderIndex} (« ${nextMilestone.label} ») avant livraison.`,
    explanationEn: `Top-up funding required to fully secure Milestone ${nextMilestone.orderIndex} ("${nextMilestone.label}") before delivery.`,
  };
}

/**
 * Checks whether a freelancer can submit deliverables for a milestone.
 * A milestone must be fully funded before deliverables can be submitted.
 */
export function canMilestoneSubmitDeliverable(
  milestone: Pick<
    MilestoneFundingState,
    "amountCents" | "fundedCents" | "status" | "orderIndex" | "label"
  >,
  isDisputed: boolean
): {
  allowed: boolean;
  reasonFr?: string;
  reasonEn?: string;
} {
  if (isDisputed) {
    return {
      allowed: false,
      reasonFr: "Ce jalon fait l'objet d'un litige ouvert ; la soumission est suspendue.",
      reasonEn: "This milestone has an open dispute; deliverable submission is suspended.",
    };
  }
  if (milestone.fundedCents < milestone.amountCents) {
    return {
      allowed: false,
      reasonFr: `Le jalon ${milestone.orderIndex} (« ${milestone.label} ») doit être financé à 100 % avant la soumission officielle des livrables. Vous pouvez préparer un brouillon, mais le travail n'est protégé qu'une fois le jalon intégralement financé.`,
      reasonEn: `Milestone ${milestone.orderIndex} ("${milestone.label}") must be 100% funded before official deliverable submission. You may prepare a draft, but work is only payment-protected once the milestone is fully funded.`,
    };
  }
  if (
    milestone.status !== "FUNDED" &&
    milestone.status !== "CHANGES_REQUESTED"
  ) {
    return {
      allowed: false,
      reasonFr: `Le jalon est actuellement à l'état « ${milestone.status} » et n'attend pas de nouvelle soumission.`,
      reasonEn: `Milestone is currently in state "${milestone.status}" and cannot accept a new submission.`,
    };
  }
  return { allowed: true };
}

/**
 * Evaluates whether a séquestre has reached a terminal state.
 * A séquestre becomes COMPLETED only when EVERY milestone has reached RELEASED
 * and no open dispute remains.
 */
export function evaluateSequestreLifecycleFromMilestones(params: {
  currentStatus: SequestreStatus;
  milestones: readonly Pick<
    MilestoneFundingState,
    "status" | "amountCents" | "fundedCents" | "releasedCents" | "refundedCents"
  >[];
  hasOpenDispute: boolean;
}): SequestreStatus {
  const { currentStatus, milestones, hasOpenDispute } = params;
  if (
    currentStatus !== "ACTIVE" ||
    milestones.length === 0 ||
    hasOpenDispute
  ) {
    return currentStatus;
  }

  const allReleased = milestones.every((m) => m.status === "RELEASED");
  if (allReleased) {
    return "COMPLETED";
  }

  const fundedMilestones = milestones.filter((m) => m.fundedCents > 0);
  if (
    fundedMilestones.length > 0 &&
    fundedMilestones.every((m) => m.status === "REFUNDED") &&
    milestones.every(
      (m) => m.status === "REFUNDED" || m.status === "CANCELLED" || m.fundedCents === 0
    )
  ) {
    return "REFUNDED";
  }

  return currentStatus;
}
