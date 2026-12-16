export type RelationshipTier = "NEW" | "PROVEN" | "TRUSTED";

export type FeeBearer = "FREELANCER" | "CLIENT" | "SPLIT_50_50";

export interface PricingCalculationInput {
  /** Total agreement value in integer euro cents (estimate base). */
  totalAgreementCents: number;
  /** Relationship tier for provisional rate lookup. */
  relationshipTier: RelationshipTier;
  /** Who bears the provisional fee estimate. */
  feeBearer: FeeBearer;
  /** Initial funding basis points (e.g., 3000 for 30% acompte, 10000 for 100% full funding). */
  initialFundingBps?: number;
}

export interface PricingCalculationResult {
  totalAgreementCents: number;
  relationshipTier: RelationshipTier;
  feeBearer: FeeBearer;
  isFreeTier: boolean;
  rateBps: number;
  minimumApplied: boolean;
  capApplied: boolean;
  /** Provisional fee estimate in integer cents (never collected in Stage 1). */
  estimatedFeeCents: number;
  freelancerFeeShareCents: number;
  clientFeeShareCents: number;
  /** Initial funding principal in integer cents (e.g., €3,600 on €12,000 at 30%). */
  initialFundingPrincipalCents: number;
  /** Remaining principal to be funded in subsequent milestone top-ups. */
  remainingUnfundedPrincipalCents: number;
  /** Always 0 in Stage 1: fee collection is disabled pending Stage 2 rules. */
  collectedFeeCents: 0;
  feeCollectionStatus: "DISABLED_STAGE_1_ESTIMATE_ONLY";
}

export const FREE_TIER_MAX_CENTS = 100_000; // €1,000.00
export const NEW_TIER_RATE_BPS = 490; // 4.9%
export const NEW_TIER_MIN_FEE_CENTS = 900; // €9.00
export const PROVEN_TIER_RATE_BPS = 290; // 2.9%
export const TRUSTED_TIER_RATE_BPS = 190; // 1.9%
export const TRUSTED_TIER_CAP_FEE_CENTS = 99_000; // €990.00

export interface TrustTierResolutionInput {
  cleanCompletedCount: number;
  injectedTrustedOverride?: boolean;
}

export class TrustTierService {
  /**
   * Resolves the relationship tier for a freelancer-client pair.
   * Zero clean completions = NEW; >= 1 clean completion = PROVEN.
   * Production Trusted eligibility algorithm is not yet approved; Trusted is
   * injectable for calculator/tests and seeded demo data.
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

/**
 * Pure, deterministic Stage 1 provisional fee calculator.
 * Uses integer cents and rounds to nearest cent (`Math.round`).
 */
export function calculateProvisionalPricing(
  input: PricingCalculationInput
): PricingCalculationResult {
  const { totalAgreementCents, relationshipTier, feeBearer } = input;
  const initialFundingBps = input.initialFundingBps ?? 10_000;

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

  const initialFundingPrincipalCents = Math.round(
    (totalAgreementCents * initialFundingBps) / 10_000
  );
  const remainingUnfundedPrincipalCents =
    totalAgreementCents - initialFundingPrincipalCents;

  // Free tier boundary: up to and including €1,000.00 (100_000 cents)
  if (totalAgreementCents <= FREE_TIER_MAX_CENTS) {
    return {
      totalAgreementCents,
      relationshipTier,
      feeBearer,
      isFreeTier: true,
      rateBps: 0,
      minimumApplied: false,
      capApplied: false,
      estimatedFeeCents: 0,
      freelancerFeeShareCents: 0,
      clientFeeShareCents: 0,
      initialFundingPrincipalCents,
      remainingUnfundedPrincipalCents,
      collectedFeeCents: 0,
      feeCollectionStatus: "DISABLED_STAGE_1_ESTIMATE_ONLY",
    };
  }

  let rateBps = NEW_TIER_RATE_BPS;
  let estimatedFeeCents = 0;
  let minimumApplied = false;
  let capApplied = false;

  if (relationshipTier === "NEW") {
    rateBps = NEW_TIER_RATE_BPS;
    const rawFee = Math.round((totalAgreementCents * rateBps) / 10_000);
    if (rawFee < NEW_TIER_MIN_FEE_CENTS) {
      estimatedFeeCents = NEW_TIER_MIN_FEE_CENTS;
      minimumApplied = true;
    } else {
      estimatedFeeCents = rawFee;
    }
  } else if (relationshipTier === "PROVEN") {
    rateBps = PROVEN_TIER_RATE_BPS;
    estimatedFeeCents = Math.round((totalAgreementCents * rateBps) / 10_000);
  } else if (relationshipTier === "TRUSTED") {
    rateBps = TRUSTED_TIER_RATE_BPS;
    const rawFee = Math.round((totalAgreementCents * rateBps) / 10_000);
    if (rawFee > TRUSTED_TIER_CAP_FEE_CENTS) {
      estimatedFeeCents = TRUSTED_TIER_CAP_FEE_CENTS;
      capApplied = true;
    } else {
      estimatedFeeCents = rawFee;
    }
  } else {
    throw new Error(`Unsupported relationship tier: ${String(relationshipTier)}`);
  }

  let freelancerFeeShareCents = 0;
  let clientFeeShareCents = 0;

  if (feeBearer === "FREELANCER") {
    freelancerFeeShareCents = estimatedFeeCents;
    clientFeeShareCents = 0;
  } else if (feeBearer === "CLIENT") {
    freelancerFeeShareCents = 0;
    clientFeeShareCents = estimatedFeeCents;
  } else if (feeBearer === "SPLIT_50_50") {
    freelancerFeeShareCents = Math.floor(estimatedFeeCents / 2);
    clientFeeShareCents = estimatedFeeCents - freelancerFeeShareCents;
  } else {
    throw new Error(`Unsupported fee bearer: ${String(feeBearer)}`);
  }

  return {
    totalAgreementCents,
    relationshipTier,
    feeBearer,
    isFreeTier: false,
    rateBps,
    minimumApplied,
    capApplied,
    estimatedFeeCents,
    freelancerFeeShareCents,
    clientFeeShareCents,
    initialFundingPrincipalCents,
    remainingUnfundedPrincipalCents,
    collectedFeeCents: 0,
    feeCollectionStatus: "DISABLED_STAGE_1_ESTIMATE_ONLY",
  };
}
