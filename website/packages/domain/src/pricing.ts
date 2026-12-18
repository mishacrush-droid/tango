export type RelationshipTier = "NEW" | "PROVEN" | "TRUSTED";

export type FeeBearer = "FREELANCER" | "CLIENT" | "SPLIT_50_50";

export const FLAT_RATE_CARD_VERSION = "RC-FLAT-490-HT-V1" as const;

/** Flat Tango Séquestre commission: 4.9% HT (490 bps) per milestone tranche. */
export const FLAT_RATE_BPS = 490;

/** Minimum commission per milestone tranche: €9.00 HT (900 cents). */
export const MIN_MILESTONE_FEE_HT_CENTS = 900;

/** Default French standard VAT (TVA): 20% (2000 bps). */
export const DEFAULT_VAT_RATE_BPS = 2_000;

/**
 * Working assumption for separate contested human dispute mediation fee
 * (borne by the losing party; subject to final calibration prior to go-live).
 */
export const DISPUTE_MEDIATION_FIXED_HT_CENTS = 4_900; // €49.00 HT
export const DISPUTE_MEDIATION_RATE_BPS = 200; // 2.0% of disputed amount

/** Retained alias pointing to the flat 4.9% HT rate (490 bps). */
export const NEW_TIER_RATE_BPS = FLAT_RATE_BPS;

/** Retained alias pointing to the €9.00 HT minimum per milestone tranche. */
export const NEW_TIER_MIN_FEE_CENTS = MIN_MILESTONE_FEE_HT_CENTS;

export interface FeeSplitBreakdown {
  freelancerFeeHtCents: number;
  freelancerVatCents: number;
  freelancerFeeTtcCents: number;
  clientFeeHtCents: number;
  clientVatCents: number;
  clientFeeTtcCents: number;
}

export interface MilestoneTranchePricingInput {
  principalCents: number;
  feeBearer: FeeBearer;
  vatRateBps?: number;
  milestoneId?: string;
  label?: string;
}

export interface MilestoneTranchePricingResult extends FeeSplitBreakdown {
  milestoneId?: string;
  label?: string;
  principalCents: number;
  rateBps: number;
  minimumApplied: boolean;
  feeHtCents: number;
  vatRateBps: number;
  vatCents: number;
  feeTtcCents: number;
  /** Gross amount the client funds for this tranche (principal + client TTC fee share). */
  grossClientFundingCents: number;
  /** Net payout the freelancer receives on release (principal - freelancer TTC fee share). */
  netFreelancerPayoutCents: number;
}

export interface AllocatedMilestoneSliceInput {
  milestoneId: string;
  label?: string;
  allocatedCents: number;
  milestoneTotalCents: number;
  previouslyQuotedPrincipalCents?: number;
  previouslyQuotedFeeHtCents?: number;
}

export interface PricingCalculationInput {
  /** Total agreement value in integer euro cents. */
  totalAgreementCents: number;
  /**
   * Optional per-milestone principal amounts in integer euro cents.
   * When provided, fees (including the €9.00 HT minimum) are computed per milestone tranche
   * and summed. When omitted, the total is priced as a single milestone tranche.
   */
  milestoneAmountsCents?: readonly number[];
  /**
   * Non-pricing client relationship history label (retained for DB/audit compatibility
   * and the payor reliability graph). Does NOT alter the flat 4.9% HT fee.
   */
  relationshipTier?: RelationshipTier;
  /** Who bears the Tango Séquestre fee. */
  feeBearer: FeeBearer;
  /** Initial funding basis points (e.g., 3000 for 30% acompte, 10000 for 100% full funding). */
  initialFundingBps?: number;
  /** VAT rate in basis points (defaults to 2000 = 20% French standard TVA). */
  vatRateBps?: number;
}

export interface PricingCalculationResult {
  rateCardVersion: typeof FLAT_RATE_CARD_VERSION;
  totalAgreementCents: number;
  /** Non-pricing client relationship history metadata (never modifies fee rate). */
  relationshipTier: RelationshipTier;
  feeBearer: FeeBearer;
  /** Always false: the free tier has been eliminated; every transaction pays 4.9% HT (min €9 HT). */
  isFreeTier: false;
  rateBps: number;
  minimumApplied: boolean;
  minimumAppliedCount: number;
  /** Always false: no maximum cap applies on large deals. */
  capApplied: false;
  /** Total provisional fee in integer euro cents, HT (excl. VAT). */
  estimatedFeeCents: number;
  /** Explicit alias of `estimatedFeeCents` (total fee HT). */
  estimatedFeeHtCents: number;
  vatRateBps: number;
  estimatedVatCents: number;
  estimatedFeeTtcCents: number;
  /** Total freelancer fee share HT (retained property name). */
  freelancerFeeShareCents: number;
  /** Total client fee share HT (retained property name). */
  clientFeeShareCents: number;
  freelancerFeeShareHtCents: number;
  freelancerVatShareCents: number;
  freelancerFeeShareTtcCents: number;
  clientFeeShareHtCents: number;
  clientVatShareCents: number;
  clientFeeShareTtcCents: number;
  /** Total client outlay across all milestones (principal + client TTC fee share). */
  grossClientTotalTtcCents: number;
  /** Total freelancer net payout across all milestones (principal - freelancer TTC fee share). */
  netFreelancerTotalCents: number;
  /** Initial funding principal in integer cents (e.g., €3,600 on €12,000 at 30%). */
  initialFundingPrincipalCents: number;
  /** Remaining principal to be funded in subsequent milestone top-ups. */
  remainingUnfundedPrincipalCents: number;
  /** Per-milestone fee breakdown (length 1 when `milestoneAmountsCents` is omitted). */
  tranches: MilestoneTranchePricingResult[];
  /** Always 0 in Stage 1: fee collection is disabled pending Stage 2 D-FEE-001 approval. */
  collectedFeeCents: 0;
  feeCollectionStatus: "DISABLED_STAGE_1_ESTIMATE_ONLY";
}

export interface RefundNetOfPspFeeInput {
  fundedPrincipalCents: number;
  fundedClientFeeTtcCents?: number;
  nonRefundablePspFeeCents?: number;
}

export interface RefundNetOfPspFeeResult {
  grossFundedCents: number;
  refundedPrincipalCents: number;
  refundedUnearnedClientFeeTtcCents: number;
  nonRefundablePspFeeCents: number;
  netClientRefundCents: number;
}

export interface DisputeMediationFeeEstimate {
  disputedAmountCents: number;
  fixedHtCents: number;
  variableHtCents: number;
  totalHtCents: number;
  vatRateBps: number;
  vatCents: number;
  totalTtcCents: number;
  borneBy: "LOSING_PARTY";
  isWorkingAssumption: true;
}

export interface TrustTierResolutionInput {
  cleanCompletedCount: number;
  injectedTrustedOverride?: boolean;
}

export class TrustTierService {
  /**
   * Resolves the non-pricing relationship history badge for a freelancer-client pair
   * (used for display and the payor reliability graph).
   * Zero clean completions = NEW; >= 1 clean completion = PROVEN.
   * Under RC-FLAT-490-HT-V1, all relationship labels share the same flat 4.9% HT fee.
   */
  static resolveTier(input: TrustTierResolutionInput): RelationshipTier {
    if (!Number.isInteger(input.cleanCompletedCount) || input.cleanCompletedCount < 0) {
      throw new Error("cleanCompletedCount must be a non-negative integer");
    }
    if (input.injectedTrustedOverride === true) {
      return "TRUSTED";
    }
    if (input.cleanCompletedCount >= 1) {
      return "PROVEN";
    }
    return "NEW";
  }
}

function assertValidVatRateBps(vatRateBps: number): void {
  if (!Number.isInteger(vatRateBps) || vatRateBps < 0 || vatRateBps > 5_000) {
    throw new Error("vatRateBps must be an integer between 0 and 5000");
  }
}

/**
 * Deterministically splits integer HT and VAT cents by fee bearer so that:
 * - `freelancerFeeHtCents + clientFeeHtCents === feeHtCents`
 * - `freelancerVatCents + clientVatCents === vatCents`
 * - Each party's TTC equals its own HT + VAT (separate invoices reconcile to the cent)
 * - Under `SPLIT_50_50`, odd-cent remainders are assigned to the client (`floor` to freelancer).
 */
export function splitFeeByBearer(
  feeHtCents: number,
  vatCents: number,
  feeBearer: FeeBearer
): FeeSplitBreakdown {
  if (!Number.isInteger(feeHtCents) || feeHtCents < 0) {
    throw new Error("feeHtCents must be a non-negative integer");
  }
  if (!Number.isInteger(vatCents) || vatCents < 0) {
    throw new Error("vatCents must be a non-negative integer");
  }

  let freelancerFeeHtCents = 0;
  let freelancerVatCents = 0;
  let clientFeeHtCents = 0;
  let clientVatCents = 0;

  if (feeBearer === "FREELANCER") {
    freelancerFeeHtCents = feeHtCents;
    freelancerVatCents = vatCents;
  } else if (feeBearer === "CLIENT") {
    clientFeeHtCents = feeHtCents;
    clientVatCents = vatCents;
  } else if (feeBearer === "SPLIT_50_50") {
    freelancerFeeHtCents = Math.floor(feeHtCents / 2);
    clientFeeHtCents = feeHtCents - freelancerFeeHtCents;
    freelancerVatCents = Math.floor(vatCents / 2);
    clientVatCents = vatCents - freelancerVatCents;
  } else {
    throw new Error(`Unsupported fee bearer: ${String(feeBearer)}`);
  }

  return {
    freelancerFeeHtCents,
    freelancerVatCents,
    freelancerFeeTtcCents: freelancerFeeHtCents + freelancerVatCents,
    clientFeeHtCents,
    clientVatCents,
    clientFeeTtcCents: clientFeeHtCents + clientVatCents,
  };
}

/**
 * Pure, deterministic per-milestone fee calculator under RC-FLAT-490-HT-V1:
 * flat 4.9% HT, minimum €9.00 HT per milestone tranche, no cap, no free tier, + VAT (default 20%).
 */
export function calculateMilestoneTranchePricing(
  input: MilestoneTranchePricingInput
): MilestoneTranchePricingResult {
  const { principalCents, feeBearer, milestoneId, label } = input;
  const vatRateBps = input.vatRateBps ?? DEFAULT_VAT_RATE_BPS;

  if (!Number.isInteger(principalCents) || principalCents <= 0) {
    throw new Error("principalCents must be a positive integer in euro cents");
  }
  assertValidVatRateBps(vatRateBps);

  const rawFeeHtCents = Math.round((principalCents * FLAT_RATE_BPS) / 10_000);
  const minimumApplied = rawFeeHtCents < MIN_MILESTONE_FEE_HT_CENTS;
  const feeHtCents = minimumApplied ? MIN_MILESTONE_FEE_HT_CENTS : rawFeeHtCents;
  const vatCents = Math.round((feeHtCents * vatRateBps) / 10_000);
  const feeTtcCents = feeHtCents + vatCents;
  const split = splitFeeByBearer(feeHtCents, vatCents, feeBearer);

  return {
    ...(milestoneId !== undefined ? { milestoneId } : {}),
    ...(label !== undefined ? { label } : {}),
    principalCents,
    rateBps: FLAT_RATE_BPS,
    minimumApplied,
    feeHtCents,
    vatRateBps,
    vatCents,
    feeTtcCents,
    ...split,
    grossClientFundingCents: principalCents + split.clientFeeTtcCents,
    netFreelancerPayoutCents: principalCents - split.freelancerFeeTtcCents,
  };
}

/**
 * Returns the smallest milestone principal (in cents) such that the freelancer's net payout
 * after deducting their TTC fee share remains strictly positive (>= €0.01).
 */
export function calculateMinimumMilestonePrincipalCents(
  feeBearer: FeeBearer,
  vatRateBps = DEFAULT_VAT_RATE_BPS
): number {
  assertValidVatRateBps(vatRateBps);
  const minVatCents = Math.round((MIN_MILESTONE_FEE_HT_CENTS * vatRateBps) / 10_000);
  const minSplit = splitFeeByBearer(MIN_MILESTONE_FEE_HT_CENTS, minVatCents, feeBearer);
  return minSplit.freelancerFeeTtcCents + 1;
}

/**
 * Ensures a milestone principal strictly exceeds the freelancer's TTC fee share
 * (prevents zero or negative payouts on tiny milestones when the €9.00 HT minimum applies).
 */
export function assertMilestoneCoversFreelancerFee(
  principalCents: number,
  feeBearer: FeeBearer,
  vatRateBps = DEFAULT_VAT_RATE_BPS,
  label?: string
): void {
  const tranche = calculateMilestoneTranchePricing({
    principalCents,
    feeBearer,
    vatRateBps,
  });
  if (tranche.netFreelancerPayoutCents <= 0) {
    const minRequiredCents = calculateMinimumMilestonePrincipalCents(
      feeBearer,
      vatRateBps
    );
    const descriptor = label ? `Milestone "${label}"` : "Milestone";
    throw new Error(
      `${descriptor} amount (${(principalCents / 100).toFixed(
        2
      )} EUR) must be at least ${(minRequiredCents / 100).toFixed(
        2
      )} EUR so net freelancer payout remains positive after the €9.00 HT minimum fee + VAT.`
    );
  }
}

/**
 * Computes incremental pro-rata fees for a funding intent's allocated milestone slices.
 * Guarantees the €9.00 HT minimum is applied once per milestone tranche (never doubled
 * if a single milestone is funded across multiple partial payments).
 */
export function calculateAllocatedTranchePricing(input: {
  allocations: readonly AllocatedMilestoneSliceInput[];
  feeBearer: FeeBearer;
  vatRateBps?: number;
}): {
  rateCardVersion: typeof FLAT_RATE_CARD_VERSION;
  principalBaseCents: number;
  feeHtCents: number;
  vatRateBps: number;
  vatCents: number;
  feeTtcCents: number;
  minimumApplied: boolean;
  minimumAppliedCount: number;
  tranches: MilestoneTranchePricingResult[];
} & FeeSplitBreakdown {
  const vatRateBps = input.vatRateBps ?? DEFAULT_VAT_RATE_BPS;
  assertValidVatRateBps(vatRateBps);

  if (input.allocations.length === 0) {
    throw new Error("At least one milestone allocation is required");
  }

  const tranches: MilestoneTranchePricingResult[] = [];
  let principalBaseCents = 0;
  let feeHtCents = 0;
  let vatCents = 0;
  let feeTtcCents = 0;
  let freelancerFeeHtCents = 0;
  let freelancerVatCents = 0;
  let freelancerFeeTtcCents = 0;
  let clientFeeHtCents = 0;
  let clientVatCents = 0;
  let clientFeeTtcCents = 0;
  let minimumAppliedCount = 0;

  for (const slice of input.allocations) {
    if (!Number.isInteger(slice.allocatedCents) || slice.allocatedCents <= 0) {
      throw new Error("allocatedCents must be a positive integer");
    }
    const prevPrincipal = slice.previouslyQuotedPrincipalCents ?? 0;
    const prevFeeHt = slice.previouslyQuotedFeeHtCents ?? 0;
    if (!Number.isInteger(prevPrincipal) || prevPrincipal < 0) {
      throw new Error("previouslyQuotedPrincipalCents must be a non-negative integer");
    }
    if (!Number.isInteger(prevFeeHt) || prevFeeHt < 0) {
      throw new Error("previouslyQuotedFeeHtCents must be a non-negative integer");
    }

    let tranche: MilestoneTranchePricingResult;
    if (prevPrincipal === 0 && prevFeeHt === 0) {
      tranche = calculateMilestoneTranchePricing({
        milestoneId: slice.milestoneId,
        label: slice.label,
        principalCents: slice.allocatedCents,
        feeBearer: input.feeBearer,
        vatRateBps,
      });
    } else {
      const cumTarget = calculateMilestoneTranchePricing({
        principalCents: prevPrincipal + slice.allocatedCents,
        feeBearer: input.feeBearer,
        vatRateBps,
      });
      const incrementalFeeHt = Math.max(0, cumTarget.feeHtCents - prevFeeHt);
      const prevVat = Math.round((prevFeeHt * vatRateBps) / 10_000);
      const incrementalVat = Math.max(0, cumTarget.vatCents - prevVat);
      const incrementalTtc = incrementalFeeHt + incrementalVat;
      const split = splitFeeByBearer(incrementalFeeHt, incrementalVat, input.feeBearer);
      tranche = {
        milestoneId: slice.milestoneId,
        ...(slice.label !== undefined ? { label: slice.label } : {}),
        principalCents: slice.allocatedCents,
        rateBps: FLAT_RATE_BPS,
        minimumApplied: cumTarget.minimumApplied && incrementalFeeHt > 0,
        feeHtCents: incrementalFeeHt,
        vatRateBps,
        vatCents: incrementalVat,
        feeTtcCents: incrementalTtc,
        ...split,
        grossClientFundingCents: slice.allocatedCents + split.clientFeeTtcCents,
        netFreelancerPayoutCents: slice.allocatedCents - split.freelancerFeeTtcCents,
      };
    }

    tranches.push(tranche);
    principalBaseCents += tranche.principalCents;
    feeHtCents += tranche.feeHtCents;
    vatCents += tranche.vatCents;
    feeTtcCents += tranche.feeTtcCents;
    freelancerFeeHtCents += tranche.freelancerFeeHtCents;
    freelancerVatCents += tranche.freelancerVatCents;
    freelancerFeeTtcCents += tranche.freelancerFeeTtcCents;
    clientFeeHtCents += tranche.clientFeeHtCents;
    clientVatCents += tranche.clientVatCents;
    clientFeeTtcCents += tranche.clientFeeTtcCents;
    if (tranche.minimumApplied) minimumAppliedCount += 1;
  }

  return {
    rateCardVersion: FLAT_RATE_CARD_VERSION,
    principalBaseCents,
    feeHtCents,
    vatRateBps,
    vatCents,
    feeTtcCents,
    freelancerFeeHtCents,
    freelancerVatCents,
    freelancerFeeTtcCents,
    clientFeeHtCents,
    clientVatCents,
    clientFeeTtcCents,
    minimumApplied: minimumAppliedCount > 0,
    minimumAppliedCount,
    tranches,
  };
}

/**
 * Pure, deterministic fee calculator for Tango Séquestre under RC-FLAT-490-HT-V1:
 * - Flat 4.9% HT per milestone tranche (490 bps)
 * - Minimum €9.00 HT per milestone tranche (900 cents)
 * - No free tier, no maximum cap
 * - Default +20% French standard TVA (2000 bps)
 * - Earned strictly upon milestone release (held as deferred liability while funded)
 */
export function calculateProvisionalPricing(
  input: PricingCalculationInput
): PricingCalculationResult {
  const { totalAgreementCents, feeBearer } = input;
  const relationshipTier: RelationshipTier = input.relationshipTier ?? "NEW";
  const initialFundingBps = input.initialFundingBps ?? 10_000;
  const vatRateBps = input.vatRateBps ?? DEFAULT_VAT_RATE_BPS;

  if (!Number.isInteger(totalAgreementCents) || totalAgreementCents <= 0) {
    throw new Error("totalAgreementCents must be a positive integer in euro cents");
  }
  if (
    !Number.isInteger(initialFundingBps) ||
    initialFundingBps <= 0 ||
    initialFundingBps > 10_000
  ) {
    throw new Error("initialFundingBps must be an integer between 1 and 10000");
  }
  assertValidVatRateBps(vatRateBps);
  if (
    relationshipTier !== "NEW" &&
    relationshipTier !== "PROVEN" &&
    relationshipTier !== "TRUSTED"
  ) {
    throw new Error(`Unsupported relationship tier: ${String(relationshipTier)}`);
  }

  let trancheAmounts: readonly number[];
  if (input.milestoneAmountsCents !== undefined) {
    if (input.milestoneAmountsCents.length === 0) {
      throw new Error("milestoneAmountsCents must contain at least one milestone");
    }
    const sum = input.milestoneAmountsCents.reduce((acc, amt) => {
      if (!Number.isInteger(amt) || amt <= 0) {
        throw new Error("Each milestone amount must be a positive integer in euro cents");
      }
      return acc + amt;
    }, 0);
    if (sum !== totalAgreementCents) {
      throw new Error(
        `milestoneAmountsCents sum (${sum}) must equal totalAgreementCents (${totalAgreementCents})`
      );
    }
    trancheAmounts = input.milestoneAmountsCents;
  } else {
    trancheAmounts = [totalAgreementCents];
  }

  const initialFundingPrincipalCents = Math.round(
    (totalAgreementCents * initialFundingBps) / 10_000
  );
  const remainingUnfundedPrincipalCents =
    totalAgreementCents - initialFundingPrincipalCents;

  const tranches = trancheAmounts.map((principalCents, index) =>
    calculateMilestoneTranchePricing({
      label: `M${index + 1}`,
      principalCents,
      feeBearer,
      vatRateBps,
    })
  );

  let estimatedFeeHtCents = 0;
  let estimatedVatCents = 0;
  let estimatedFeeTtcCents = 0;
  let freelancerFeeShareHtCents = 0;
  let freelancerVatShareCents = 0;
  let freelancerFeeShareTtcCents = 0;
  let clientFeeShareHtCents = 0;
  let clientVatShareCents = 0;
  let clientFeeShareTtcCents = 0;
  let minimumAppliedCount = 0;

  for (const t of tranches) {
    estimatedFeeHtCents += t.feeHtCents;
    estimatedVatCents += t.vatCents;
    estimatedFeeTtcCents += t.feeTtcCents;
    freelancerFeeShareHtCents += t.freelancerFeeHtCents;
    freelancerVatShareCents += t.freelancerVatCents;
    freelancerFeeShareTtcCents += t.freelancerFeeTtcCents;
    clientFeeShareHtCents += t.clientFeeHtCents;
    clientVatShareCents += t.clientVatCents;
    clientFeeShareTtcCents += t.clientFeeTtcCents;
    if (t.minimumApplied) minimumAppliedCount += 1;
  }

  return {
    rateCardVersion: FLAT_RATE_CARD_VERSION,
    totalAgreementCents,
    relationshipTier,
    feeBearer,
    isFreeTier: false,
    rateBps: FLAT_RATE_BPS,
    minimumApplied: minimumAppliedCount > 0,
    minimumAppliedCount,
    capApplied: false,
    estimatedFeeCents: estimatedFeeHtCents,
    estimatedFeeHtCents,
    vatRateBps,
    estimatedVatCents,
    estimatedFeeTtcCents,
    freelancerFeeShareCents: freelancerFeeShareHtCents,
    clientFeeShareCents: clientFeeShareHtCents,
    freelancerFeeShareHtCents,
    freelancerVatShareCents,
    freelancerFeeShareTtcCents,
    clientFeeShareHtCents,
    clientVatShareCents,
    clientFeeShareTtcCents,
    grossClientTotalTtcCents: totalAgreementCents + clientFeeShareTtcCents,
    netFreelancerTotalCents: totalAgreementCents - freelancerFeeShareTtcCents,
    initialFundingPrincipalCents,
    remainingUnfundedPrincipalCents,
    tranches,
    collectedFeeCents: 0,
    feeCollectionStatus: "DISABLED_STAGE_1_ESTIMATE_ONLY",
  };
}

/**
 * Computes the net client refund for a refunded milestone tranche.
 * Tango refunds 100% of its unearned fee minus the actual non-refundable PSP commission
 * across all fee-bearer modes (disclosed in the CGU).
 */
export function calculateRefundNetOfPspFee(
  input: RefundNetOfPspFeeInput
): RefundNetOfPspFeeResult {
  const fundedPrincipalCents = input.fundedPrincipalCents;
  const fundedClientFeeTtcCents = input.fundedClientFeeTtcCents ?? 0;
  const nonRefundablePspFeeCents = input.nonRefundablePspFeeCents ?? 0;

  if (!Number.isSafeInteger(fundedPrincipalCents) || fundedPrincipalCents < 0) {
    throw new Error("fundedPrincipalCents must be a non-negative integer");
  }
  if (!Number.isSafeInteger(fundedClientFeeTtcCents) || fundedClientFeeTtcCents < 0) {
    throw new Error("fundedClientFeeTtcCents must be a non-negative integer");
  }
  if (!Number.isSafeInteger(nonRefundablePspFeeCents) || nonRefundablePspFeeCents < 0) {
    throw new Error("nonRefundablePspFeeCents must be a non-negative integer");
  }

  const grossFundedCents = fundedPrincipalCents + fundedClientFeeTtcCents;
  if (nonRefundablePspFeeCents > grossFundedCents) {
    throw new Error(
      `nonRefundablePspFeeCents (${nonRefundablePspFeeCents}) cannot exceed gross funded amount (${grossFundedCents})`
    );
  }

  return {
    grossFundedCents,
    refundedPrincipalCents: fundedPrincipalCents,
    refundedUnearnedClientFeeTtcCents: fundedClientFeeTtcCents,
    nonRefundablePspFeeCents,
    netClientRefundCents: grossFundedCents - nonRefundablePspFeeCents,
  };
}

/**
 * Estimates the separate contested human dispute mediation fee
 * (working assumption: €49.00 HT + 2% of disputed amount, paid by the losing party).
 */
export function calculateEstimatedDisputeMediationFee(
  disputedAmountCents: number,
  vatRateBps = DEFAULT_VAT_RATE_BPS
): DisputeMediationFeeEstimate {
  if (!Number.isSafeInteger(disputedAmountCents) || disputedAmountCents <= 0) {
    throw new Error("disputedAmountCents must be a positive integer");
  }
  assertValidVatRateBps(vatRateBps);

  const fixedHtCents = DISPUTE_MEDIATION_FIXED_HT_CENTS;
  const variableHtCents = Math.round(
    (disputedAmountCents * DISPUTE_MEDIATION_RATE_BPS) / 10_000
  );
  const totalHtCents = fixedHtCents + variableHtCents;
  const vatCents = Math.round((totalHtCents * vatRateBps) / 10_000);

  return {
    disputedAmountCents,
    fixedHtCents,
    variableHtCents,
    totalHtCents,
    vatRateBps,
    vatCents,
    totalTtcCents: totalHtCents + vatCents,
    borneBy: "LOSING_PARTY",
    isWorkingAssumption: true,
  };
}
