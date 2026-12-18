import crypto from "node:crypto";
import {
  DEFAULT_VAT_RATE_BPS,
  FLAT_RATE_CARD_VERSION,
  splitFeeByBearer,
  type FeeBearer,
  type MilestoneTranchePricingResult,
  type ReconciliationExceptionSeverity,
  type RelationshipTier,
} from "@tango/domain";
import type { LedgerEntryDirection, NormalBalanceSide } from "./index";

/** Deliberate platform transaction ceiling: €1,000,000.00 (100,000,000 cents). */
export const MAX_SAFE_PLATFORM_AMOUNT_CENTS = 100_000_000;

export type ProductionLedgerAccountCode =
  | "PSP_SAFEGUARDED_PRINCIPAL_HOLD"
  | "SEQUESTRE_PRINCIPAL_LIABILITY"
  | "DEFERRED_CLIENT_FEE_LIABILITY"
  | "PSP_PAYOUT_IN_TRANSIT"
  | "PSP_REFUND_IN_TRANSIT"
  | "TANGO_FEE_RECEIVABLE"
  | "TANGO_FEE_REVENUE_HT"
  | "FR_VAT_COLLECTED_PAYABLE"
  | "PSP_PROCESSING_FEE_EXPENSE"
  | "PSP_SETTLEMENT_CLEARING"
  | "DISPUTE_CHARGEBACK_RETURN_SUSPENSE"
  | "RECONCILIATION_VARIANCE_SUSPENSE";

export interface ProductionAccountDefinition {
  code: ProductionLedgerAccountCode;
  chartVersion: "CHART_V2_PRODUCTION_DRAFT";
  nameFr: string;
  nameEn: string;
  normalSide: NormalBalanceSide;
  currency: "EUR";
  requiresFinanceSignOff: boolean;
}

export const CHART_V2_PRODUCTION_ACCOUNTS: Readonly<
  Record<ProductionLedgerAccountCode, ProductionAccountDefinition>
> = {
  PSP_SAFEGUARDED_PRINCIPAL_HOLD: {
    code: "PSP_SAFEGUARDED_PRINCIPAL_HOLD",
    chartVersion: "CHART_V2_PRODUCTION_DRAFT",
    nameFr: "Fonds principaux cantonnés chez le PSP agréé",
    nameEn: "PSP Safeguarded Principal Hold",
    normalSide: "DEBIT",
    currency: "EUR",
    requiresFinanceSignOff: true,
  },
  SEQUESTRE_PRINCIPAL_LIABILITY: {
    code: "SEQUESTRE_PRINCIPAL_LIABILITY",
    chartVersion: "CHART_V2_PRODUCTION_DRAFT",
    nameFr: "Engagement sur principal en séquestre",
    nameEn: "Séquestre Principal Liability",
    normalSide: "CREDIT",
    currency: "EUR",
    requiresFinanceSignOff: true,
  },
  DEFERRED_CLIENT_FEE_LIABILITY: {
    code: "DEFERRED_CLIENT_FEE_LIABILITY",
    chartVersion: "CHART_V2_PRODUCTION_DRAFT",
    nameFr: "Commissions client perçues d'avance (non acquises avant libération)",
    nameEn: "Deferred Client Fee Liability (Unearned Until Release)",
    normalSide: "CREDIT",
    currency: "EUR",
    requiresFinanceSignOff: true,
  },
  PSP_PAYOUT_IN_TRANSIT: {
    code: "PSP_PAYOUT_IN_TRANSIT",
    chartVersion: "CHART_V2_PRODUCTION_DRAFT",
    nameFr: "Virements de libération en cours de règlement",
    nameEn: "PSP Payout in Transit",
    normalSide: "DEBIT",
    currency: "EUR",
    requiresFinanceSignOff: true,
  },
  PSP_REFUND_IN_TRANSIT: {
    code: "PSP_REFUND_IN_TRANSIT",
    chartVersion: "CHART_V2_PRODUCTION_DRAFT",
    nameFr: "Remboursements en cours de règlement",
    nameEn: "PSP Refund in Transit",
    normalSide: "DEBIT",
    currency: "EUR",
    requiresFinanceSignOff: true,
  },
  TANGO_FEE_RECEIVABLE: {
    code: "TANGO_FEE_RECEIVABLE",
    chartVersion: "CHART_V2_PRODUCTION_DRAFT",
    nameFr: "Créance de commission Tango Séquestre",
    nameEn: "Tango Fee Receivable",
    normalSide: "DEBIT",
    currency: "EUR",
    requiresFinanceSignOff: true,
  },
  TANGO_FEE_REVENUE_HT: {
    code: "TANGO_FEE_REVENUE_HT",
    chartVersion: "CHART_V2_PRODUCTION_DRAFT",
    nameFr: "Produits de commissions Tango Séquestre (HT)",
    nameEn: "Tango Séquestre Fee Revenue (Excl. VAT)",
    normalSide: "CREDIT",
    currency: "EUR",
    requiresFinanceSignOff: true,
  },
  FR_VAT_COLLECTED_PAYABLE: {
    code: "FR_VAT_COLLECTED_PAYABLE",
    chartVersion: "CHART_V2_PRODUCTION_DRAFT",
    nameFr: "TVA collectée sur commissions (20 %)",
    nameEn: "French VAT Collected Payable (20%)",
    normalSide: "CREDIT",
    currency: "EUR",
    requiresFinanceSignOff: true,
  },
  PSP_PROCESSING_FEE_EXPENSE: {
    code: "PSP_PROCESSING_FEE_EXPENSE",
    chartVersion: "CHART_V2_PRODUCTION_DRAFT",
    nameFr: "Charges de traitement PSP observées",
    nameEn: "Observed PSP Processing Fee Expense",
    normalSide: "DEBIT",
    currency: "EUR",
    requiresFinanceSignOff: true,
  },
  PSP_SETTLEMENT_CLEARING: {
    code: "PSP_SETTLEMENT_CLEARING",
    chartVersion: "CHART_V2_PRODUCTION_DRAFT",
    nameFr: "Compte de liaison règlement PSP",
    nameEn: "PSP Settlement Clearing",
    normalSide: "CREDIT",
    currency: "EUR",
    requiresFinanceSignOff: true,
  },
  DISPUTE_CHARGEBACK_RETURN_SUSPENSE: {
    code: "DISPUTE_CHARGEBACK_RETURN_SUSPENSE",
    chartVersion: "CHART_V2_PRODUCTION_DRAFT",
    nameFr: "Compte d'attente impayés / rejets SEPA / rétrofacturations",
    nameEn: "Chargeback & SEPA Return Suspense",
    normalSide: "DEBIT",
    currency: "EUR",
    requiresFinanceSignOff: true,
  },
  RECONCILIATION_VARIANCE_SUSPENSE: {
    code: "RECONCILIATION_VARIANCE_SUSPENSE",
    chartVersion: "CHART_V2_PRODUCTION_DRAFT",
    nameFr: "Compte d'attente écarts de rapprochement",
    nameEn: "Reconciliation Variance Suspense",
    normalSide: "CREDIT",
    currency: "EUR",
    requiresFinanceSignOff: true,
  },
} as const;

export interface ProductionJournalLineInput {
  accountCode: ProductionLedgerAccountCode;
  direction: LedgerEntryDirection;
  amountCents: number;
}

export function assertSafeMonetaryCents(
  amountCents: number,
  fieldName = "amountCents"
): void {
  if (
    !Number.isSafeInteger(amountCents) ||
    amountCents < 0 ||
    amountCents > MAX_SAFE_PLATFORM_AMOUNT_CENTS
  ) {
    throw new Error(
      `${fieldName} (${amountCents}) must be a safe non-negative integer <= ${MAX_SAFE_PLATFORM_AMOUNT_CENTS} cents`
    );
  }
}

export function validateProductionBalancedJournalLines(
  lines: readonly ProductionJournalLineInput[],
  options?: { feeCollectionApproved?: boolean }
): void {
  if (lines.length < 2) {
    throw new Error(
      "Production journal requires at least two lines (empty or single-line journals are aborted)"
    );
  }

  let totalDebit = 0;
  let totalCredit = 0;
  const feeAccounts = new Set<ProductionLedgerAccountCode>([
    "DEFERRED_CLIENT_FEE_LIABILITY",
    "TANGO_FEE_RECEIVABLE",
    "TANGO_FEE_REVENUE_HT",
    "FR_VAT_COLLECTED_PAYABLE",
  ]);

  for (const line of lines) {
    if (!CHART_V2_PRODUCTION_ACCOUNTS[line.accountCode]) {
      throw new Error(`Unknown CHART_V2 account code: ${String(line.accountCode)}`);
    }
    if (feeAccounts.has(line.accountCode) && !options?.feeCollectionApproved) {
      throw new Error(
        `Fee journal account "${line.accountCode}" rejected because FEE_COLLECTION_ENABLED=false (D-FEE-001 blocked)`
      );
    }
    assertSafeMonetaryCents(line.amountCents, `line(${line.accountCode})`);
    if (line.amountCents <= 0) {
      throw new Error("Journal line amountCents must be strictly positive");
    }
    if (line.direction === "DEBIT") {
      totalDebit += line.amountCents;
    } else {
      totalCredit += line.amountCents;
    }
  }

  if (totalDebit !== totalCredit) {
    throw new Error(
      `Unbalanced CHART_V2 journal: debits (${totalDebit}) !== credits (${totalCredit})`
    );
  }
}

export interface ImmutableFeeQuoteSpec {
  rateCardVersion: string;
  relationshipTier: RelationshipTier;
  tierEvidenceSummary: string;
  feeBearer: FeeBearer;
  principalBaseCents: number;
  feeHtCents: number;
  vatRateBps: number;
  vatCents: number;
  feeTtcCents: number;
  clientFeeShareHtCents: number;
  clientVatShareCents: number;
  clientFeeShareTtcCents: number;
  freelancerFeeShareHtCents: number;
  freelancerVatShareCents: number;
  freelancerFeeShareTtcCents: number;
  grossClientChargeCents: number;
  netFreelancerSettlementCents: number;
  tranches?: MilestoneTranchePricingResult[];
  feeCollectionEnabled: boolean;
}

/**
 * Builds an immutable fee quote snapshot under RC-FLAT-490-HT-V1.
 * While `feeCollectionEnabled === false` (until D-FEE-001 is approved), actual collected
 * fee/VAT/client gross/freelancer deduction remain exact principal-only (`0` collected).
 * When `feeCollectionEnabled === true` (in Finance vector verification tests or post-D-FEE-001),
 * computes exact HT, VAT (default 20%), client/freelancer HT/VAT/TTC shares, gross charge,
 * and net payout. Revenue itself is recognized only upon milestone release.
 */
export function buildImmutableFeeQuoteSnapshot(params: {
  principalBaseCents: number;
  estimatedFeeHtCents: number;
  relationshipTier: RelationshipTier;
  tierEvidenceSummary: string;
  feeBearer: FeeBearer;
  feeCollectionEnabled: boolean;
  vatRateBps?: number;
  /** Optional pre-summed VAT cents across multiple milestone tranches (avoids rounding drift). */
  estimatedVatCents?: number;
  clientFeeHtCents?: number;
  clientVatCents?: number;
  freelancerFeeHtCents?: number;
  freelancerVatCents?: number;
  tranches?: MilestoneTranchePricingResult[];
  rateCardVersion?: string;
}): ImmutableFeeQuoteSpec {
  assertSafeMonetaryCents(params.principalBaseCents, "principalBaseCents");
  assertSafeMonetaryCents(params.estimatedFeeHtCents, "estimatedFeeHtCents");

  const rateCardVersion = params.rateCardVersion ?? FLAT_RATE_CARD_VERSION;
  const vatRateBps = params.vatRateBps ?? DEFAULT_VAT_RATE_BPS;

  if (!params.feeCollectionEnabled || params.estimatedFeeHtCents === 0) {
    return {
      rateCardVersion,
      relationshipTier: params.relationshipTier,
      tierEvidenceSummary: params.tierEvidenceSummary,
      feeBearer: params.feeBearer,
      principalBaseCents: params.principalBaseCents,
      feeHtCents: 0,
      vatRateBps,
      vatCents: 0,
      feeTtcCents: 0,
      clientFeeShareHtCents: 0,
      clientVatShareCents: 0,
      clientFeeShareTtcCents: 0,
      freelancerFeeShareHtCents: 0,
      freelancerVatShareCents: 0,
      freelancerFeeShareTtcCents: 0,
      grossClientChargeCents: params.principalBaseCents,
      netFreelancerSettlementCents: params.principalBaseCents,
      ...(params.tranches ? { tranches: params.tranches } : {}),
      feeCollectionEnabled: false,
    };
  }

  const feeHtCents = params.estimatedFeeHtCents;
  const vatCents =
    params.estimatedVatCents ?? Math.round((feeHtCents * vatRateBps) / 10_000);
  assertSafeMonetaryCents(vatCents, "vatCents");
  const feeTtcCents = feeHtCents + vatCents;

  const hasExplicitSplit =
    params.clientFeeHtCents !== undefined &&
    params.clientVatCents !== undefined &&
    params.freelancerFeeHtCents !== undefined &&
    params.freelancerVatCents !== undefined;

  const split = hasExplicitSplit
    ? {
        clientFeeHtCents: params.clientFeeHtCents!,
        clientVatCents: params.clientVatCents!,
        clientFeeTtcCents: params.clientFeeHtCents! + params.clientVatCents!,
        freelancerFeeHtCents: params.freelancerFeeHtCents!,
        freelancerVatCents: params.freelancerVatCents!,
        freelancerFeeTtcCents:
          params.freelancerFeeHtCents! + params.freelancerVatCents!,
      }
    : splitFeeByBearer(feeHtCents, vatCents, params.feeBearer);

  if (split.clientFeeHtCents + split.freelancerFeeHtCents !== feeHtCents) {
    throw new Error("Fee split HT shares must sum strictly to feeHtCents");
  }
  if (split.clientVatCents + split.freelancerVatCents !== vatCents) {
    throw new Error("Fee split VAT shares must sum strictly to vatCents");
  }

  return {
    rateCardVersion,
    relationshipTier: params.relationshipTier,
    tierEvidenceSummary: params.tierEvidenceSummary,
    feeBearer: params.feeBearer,
    principalBaseCents: params.principalBaseCents,
    feeHtCents,
    vatRateBps,
    vatCents,
    feeTtcCents,
    clientFeeShareHtCents: split.clientFeeHtCents,
    clientVatShareCents: split.clientVatCents,
    clientFeeShareTtcCents: split.clientFeeTtcCents,
    freelancerFeeShareHtCents: split.freelancerFeeHtCents,
    freelancerVatShareCents: split.freelancerVatCents,
    freelancerFeeShareTtcCents: split.freelancerFeeTtcCents,
    grossClientChargeCents: params.principalBaseCents + split.clientFeeTtcCents,
    netFreelancerSettlementCents:
      params.principalBaseCents - split.freelancerFeeTtcCents,
    ...(params.tranches ? { tranches: params.tranches } : {}),
    feeCollectionEnabled: true,
  };
}

/**
 * Builds multi-line CHART_V2 funding journal lines.
 * Because Tango's commission is earned strictly upon milestone release, any upfront
 * client-borne fee share is held in `DEFERRED_CLIENT_FEE_LIABILITY` (zero revenue or VAT
 * is recognized at funding).
 */
export function buildProductionFundingJournalLines(params: {
  securedPrincipalCents: number;
  clientFeeTtcCents?: number;
  clientFeeHtCents?: number;
  clientVatCents?: number;
  observedPspFeeCents?: number;
  feeCollectionApproved?: boolean;
}): ProductionJournalLineInput[] {
  const clientFeeHt = params.clientFeeHtCents ?? 0;
  const clientVat = params.clientVatCents ?? 0;
  const deferredClientFeeTtc =
    params.clientFeeTtcCents ?? clientFeeHt + clientVat;
  assertSafeMonetaryCents(params.securedPrincipalCents, "securedPrincipalCents");
  assertSafeMonetaryCents(deferredClientFeeTtc, "deferredClientFeeTtc");

  const grossReceived = params.securedPrincipalCents + deferredClientFeeTtc;

  const lines: ProductionJournalLineInput[] = [
    {
      accountCode: "PSP_SAFEGUARDED_PRINCIPAL_HOLD",
      direction: "DEBIT",
      amountCents: grossReceived,
    },
    {
      accountCode: "SEQUESTRE_PRINCIPAL_LIABILITY",
      direction: "CREDIT",
      amountCents: params.securedPrincipalCents,
    },
  ];

  if (deferredClientFeeTtc > 0) {
    lines.push({
      accountCode: "DEFERRED_CLIENT_FEE_LIABILITY",
      direction: "CREDIT",
      amountCents: deferredClientFeeTtc,
    });
  }
  if ((params.observedPspFeeCents ?? 0) > 0) {
    const pspFee = params.observedPspFeeCents ?? 0;
    assertSafeMonetaryCents(pspFee, "observedPspFeeCents");
    lines.push(
      {
        accountCode: "PSP_PROCESSING_FEE_EXPENSE",
        direction: "DEBIT",
        amountCents: pspFee,
      },
      {
        accountCode: "PSP_SETTLEMENT_CLEARING",
        direction: "CREDIT",
        amountCents: pspFee,
      }
    );
  }

  validateProductionBalancedJournalLines(lines, {
    feeCollectionApproved: params.feeCollectionApproved,
  });
  return lines;
}

/**
 * Builds multi-line CHART_V2 milestone-release journal lines.
 * Recognizes both the deferred client fee share (if any) and the deducted freelancer
 * fee share (if any) into `TANGO_FEE_REVENUE_HT` and `FR_VAT_COLLECTED_PAYABLE`
 * strictly at milestone release.
 */
export function buildProductionReleaseJournalLines(params: {
  releasedPrincipalCents: number;
  clientFeeHtCents?: number;
  clientVatCents?: number;
  freelancerFeeHtCents?: number;
  freelancerVatCents?: number;
  feeCollectionApproved?: boolean;
}): ProductionJournalLineInput[] {
  const clientFeeHt = params.clientFeeHtCents ?? 0;
  const clientVat = params.clientVatCents ?? 0;
  const freelancerFeeHt = params.freelancerFeeHtCents ?? 0;
  const freelancerVat = params.freelancerVatCents ?? 0;

  assertSafeMonetaryCents(params.releasedPrincipalCents, "releasedPrincipalCents");
  assertSafeMonetaryCents(clientFeeHt, "clientFeeHtCents");
  assertSafeMonetaryCents(clientVat, "clientVatCents");
  assertSafeMonetaryCents(freelancerFeeHt, "freelancerFeeHtCents");
  assertSafeMonetaryCents(freelancerVat, "freelancerVatCents");

  const clientFeeTtc = clientFeeHt + clientVat;
  const freelancerFeeTtc = freelancerFeeHt + freelancerVat;
  const totalFeeHt = clientFeeHt + freelancerFeeHt;
  const totalVat = clientVat + freelancerVat;
  const totalFeeTtc = totalFeeHt + totalVat;

  const netPayout = params.releasedPrincipalCents - freelancerFeeTtc;
  if (netPayout <= 0) {
    throw new Error("Net freelancer payout after fee/VAT must be positive");
  }

  const lines: ProductionJournalLineInput[] = [
    {
      accountCode: "SEQUESTRE_PRINCIPAL_LIABILITY",
      direction: "DEBIT",
      amountCents: params.releasedPrincipalCents,
    },
    {
      accountCode: "PSP_SAFEGUARDED_PRINCIPAL_HOLD",
      direction: "CREDIT",
      amountCents: netPayout,
    },
  ];

  if (clientFeeTtc > 0) {
    lines.push({
      accountCode: "DEFERRED_CLIENT_FEE_LIABILITY",
      direction: "DEBIT",
      amountCents: clientFeeTtc,
    });
  }

  if (totalFeeTtc > 0) {
    lines.push(
      {
        accountCode: "PSP_SAFEGUARDED_PRINCIPAL_HOLD",
        direction: "CREDIT",
        amountCents: totalFeeTtc,
      },
      {
        accountCode: "TANGO_FEE_RECEIVABLE",
        direction: "DEBIT",
        amountCents: totalFeeTtc,
      }
    );
    if (totalFeeHt > 0) {
      lines.push({
        accountCode: "TANGO_FEE_REVENUE_HT",
        direction: "CREDIT",
        amountCents: totalFeeHt,
      });
    }
    if (totalVat > 0) {
      lines.push({
        accountCode: "FR_VAT_COLLECTED_PAYABLE",
        direction: "CREDIT",
        amountCents: totalVat,
      });
    }
  }

  validateProductionBalancedJournalLines(lines, {
    feeCollectionApproved: params.feeCollectionApproved,
  });
  return lines;
}

/**
 * Builds multi-line CHART_V2 milestone-refund journal lines.
 * Tango refunds 100% of principal + any unearned client fee (`DEFERRED_CLIENT_FEE_LIABILITY`)
 * minus the actual non-refundable PSP commission across all fee-bearer modes.
 * Zero fee revenue or VAT is recognized on a refunded milestone.
 */
export function buildProductionRefundJournalLines(params: {
  refundedPrincipalCents: number;
  refundedClientFeeTtcCents?: number;
  nonRefundablePspFeeCents?: number;
  feeCollectionApproved?: boolean;
}): ProductionJournalLineInput[] {
  const refundedPrincipal = params.refundedPrincipalCents;
  const refundedClientFeeTtc = params.refundedClientFeeTtcCents ?? 0;
  const nonRefundablePspFee = params.nonRefundablePspFeeCents ?? 0;

  assertSafeMonetaryCents(refundedPrincipal, "refundedPrincipalCents");
  assertSafeMonetaryCents(refundedClientFeeTtc, "refundedClientFeeTtcCents");
  assertSafeMonetaryCents(nonRefundablePspFee, "nonRefundablePspFeeCents");

  const grossFunded = refundedPrincipal + refundedClientFeeTtc;
  if (grossFunded <= 0) {
    throw new Error("Gross refunded amount must be strictly positive");
  }
  if (nonRefundablePspFee > grossFunded) {
    throw new Error(
      `nonRefundablePspFeeCents (${nonRefundablePspFee}) cannot exceed gross funded amount (${grossFunded})`
    );
  }

  const netClientRefund = grossFunded - nonRefundablePspFee;
  const lines: ProductionJournalLineInput[] = [];

  if (refundedPrincipal > 0) {
    lines.push({
      accountCode: "SEQUESTRE_PRINCIPAL_LIABILITY",
      direction: "DEBIT",
      amountCents: refundedPrincipal,
    });
  }
  if (refundedClientFeeTtc > 0) {
    lines.push({
      accountCode: "DEFERRED_CLIENT_FEE_LIABILITY",
      direction: "DEBIT",
      amountCents: refundedClientFeeTtc,
    });
  }
  if (netClientRefund > 0) {
    lines.push({
      accountCode: "PSP_SAFEGUARDED_PRINCIPAL_HOLD",
      direction: "CREDIT",
      amountCents: netClientRefund,
    });
  }
  if (nonRefundablePspFee > 0) {
    lines.push(
      {
        accountCode: "PSP_SAFEGUARDED_PRINCIPAL_HOLD",
        direction: "CREDIT",
        amountCents: nonRefundablePspFee,
      },
      {
        accountCode: "PSP_SETTLEMENT_CLEARING",
        direction: "DEBIT",
        amountCents: nonRefundablePspFee,
      },
      {
        accountCode: "PSP_PROCESSING_FEE_EXPENSE",
        direction: "CREDIT",
        amountCents: nonRefundablePspFee,
      }
    );
  }

  validateProductionBalancedJournalLines(lines, {
    feeCollectionApproved: params.feeCollectionApproved,
  });
  return lines;
}

// -----------------------------------------------------------------------------
// Independent Settlement Report Reconciliation Engine
// -----------------------------------------------------------------------------

export type SettlementMovementType =
  | "FUNDING"
  | "PAYOUT"
  | "REFUND"
  | "CHARGEBACK"
  | "SEPA_RETURN";

export interface SettlementReportLine {
  lineId: string;
  providerReference: string;
  sequestreId: string | null;
  movementType: SettlementMovementType;
  grossAmountCents: number;
  pspFeeCents: number;
  netAmountCents: number;
  currency: "EUR";
  valueDateIso: string;
}

export interface InternalJournalObservation {
  transactionId: string;
  sequestreId: string;
  providerReference: string;
  movementType: "FUNDING" | "PAYOUT" | "REFUND";
  principalAmountCents: number;
}

export interface ReconciliationMatchOutput {
  matchKey: string;
  providerReference: string;
  sequestreId: string;
  movementType: SettlementMovementType;
  matchedAmountCents: number;
  internalTransactionId: string;
  reportLineId: string;
}

export interface ReconciliationExceptionOutput {
  exceptionCode:
    | "MISSING_INTERNAL_JOURNAL"
    | "MISSING_PROVIDER_SETTLEMENT"
    | "AMOUNT_VARIANCE"
    | "UNEXPECTED_CHARGEBACK_OR_RETURN";
  matchingKey: string;
  providerReference: string;
  sequestreId: string | null;
  expectedAmountCents: number;
  actualAmountCents: number;
  varianceCents: number;
  severity: ReconciliationExceptionSeverity;
  summary: string;
}

export function computeSettlementReportHash(
  lines: readonly SettlementReportLine[]
): string {
  const canonical = [...lines]
    .sort((a, b) => a.lineId.localeCompare(b.lineId))
    .map(
      (l) =>
        `${l.lineId}|${l.providerReference}|${l.movementType}|${l.grossAmountCents}|${l.pspFeeCents}|${l.netAmountCents}|${l.valueDateIso}`
    )
    .join("\n");
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

/**
 * Independently reconciles external PSP/bank settlement report lines against internal
 * immutable ledger observations. Never trusts webhook HTTP 200 status alone.
 */
export function reconcileSettlementAgainstInternalJournals(params: {
  reportLines: readonly SettlementReportLine[];
  internalJournals: readonly InternalJournalObservation[];
}): {
  matches: ReconciliationMatchOutput[];
  exceptions: ReconciliationExceptionOutput[];
  blockedSequestreIds: string[];
} {
  const matches: ReconciliationMatchOutput[] = [];
  const exceptions: ReconciliationExceptionOutput[] = [];
  const blockedSet = new Set<string>();

  const internalByKey = new Map<string, InternalJournalObservation>();
  for (const j of params.internalJournals) {
    internalByKey.set(`${j.movementType}:${j.providerReference}`, j);
  }

  const matchedInternalKeys = new Set<string>();

  for (const line of params.reportLines) {
    if (
      line.movementType === "CHARGEBACK" ||
      line.movementType === "SEPA_RETURN"
    ) {
      if (line.sequestreId) blockedSet.add(line.sequestreId);
      exceptions.push({
        exceptionCode: "UNEXPECTED_CHARGEBACK_OR_RETURN",
        matchingKey: `${line.movementType}:${line.providerReference}`,
        providerReference: line.providerReference,
        sequestreId: line.sequestreId,
        expectedAmountCents: 0,
        actualAmountCents: line.grossAmountCents,
        varianceCents: -line.grossAmountCents,
        severity: "CRITICAL",
        summary: `Observed ${line.movementType} of ${line.grossAmountCents} cents on ref ${line.providerReference}`,
      });
      continue;
    }

    const key = `${line.movementType}:${line.providerReference}`;
    const internal = internalByKey.get(key);

    if (!internal) {
      if (line.sequestreId) blockedSet.add(line.sequestreId);
      exceptions.push({
        exceptionCode: "MISSING_INTERNAL_JOURNAL",
        matchingKey: key,
        providerReference: line.providerReference,
        sequestreId: line.sequestreId,
        expectedAmountCents: 0,
        actualAmountCents: line.grossAmountCents,
        varianceCents: line.grossAmountCents,
        severity: "CRITICAL",
        summary: `Provider settled ${line.movementType} (${line.grossAmountCents} cents) on ${line.providerReference} with no internal ledger journal`,
      });
      continue;
    }

    matchedInternalKeys.add(key);

    if (internal.principalAmountCents !== line.grossAmountCents) {
      blockedSet.add(internal.sequestreId);
      exceptions.push({
        exceptionCode: "AMOUNT_VARIANCE",
        matchingKey: key,
        providerReference: line.providerReference,
        sequestreId: internal.sequestreId,
        expectedAmountCents: internal.principalAmountCents,
        actualAmountCents: line.grossAmountCents,
        varianceCents: line.grossAmountCents - internal.principalAmountCents,
        severity: "CRITICAL",
        summary: `Variance on ${key}: internal ledger=${internal.principalAmountCents} cents vs PSP report=${line.grossAmountCents} cents`,
      });
    } else {
      matches.push({
        matchKey: key,
        providerReference: line.providerReference,
        sequestreId: internal.sequestreId,
        movementType: line.movementType,
        matchedAmountCents: line.grossAmountCents,
        internalTransactionId: internal.transactionId,
        reportLineId: line.lineId,
      });
    }
  }

  for (const [key, internal] of internalByKey.entries()) {
    if (!matchedInternalKeys.has(key)) {
      blockedSet.add(internal.sequestreId);
      exceptions.push({
        exceptionCode: "MISSING_PROVIDER_SETTLEMENT",
        matchingKey: key,
        providerReference: internal.providerReference,
        sequestreId: internal.sequestreId,
        expectedAmountCents: internal.principalAmountCents,
        actualAmountCents: 0,
        varianceCents: -internal.principalAmountCents,
        severity: "HIGH",
        summary: `Internal ledger journal ${internal.transactionId} (${internal.principalAmountCents} cents) missing from PSP settlement report`,
      });
    }
  }

  return {
    matches,
    exceptions,
    blockedSequestreIds: [...blockedSet],
  };
}
