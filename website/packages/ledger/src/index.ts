import crypto from "node:crypto";
import {
  CHART_V2_PRODUCTION_ACCOUNTS,
  validateProductionBalancedJournalLines,
  type ProductionJournalLineInput,
  type ProductionLedgerAccountCode,
} from "./stage2-production-ledger";

export type LedgerAccountCode =
  | "PSP_SAFEGUARDED_FUNDS_CONTROL"
  | "SEQUESTRE_PRINCIPAL_OBLIGATION";

export type NormalBalanceSide = "DEBIT" | "CREDIT";

export type LedgerEntryDirection = "DEBIT" | "CREDIT";

export type LedgerTransactionType =
  | "FUNDING_CONFIRMED"
  | "MILESTONE_RELEASE_CONFIRMED"
  | "REFUND_CONFIRMED"
  | "COMPENSATING_CORRECTION";

export interface LedgerAccountDefinition {
  code: LedgerAccountCode;
  nameFr: string;
  nameEn: string;
  normalSide: NormalBalanceSide;
  currency: "EUR";
}

export const CHART_OF_ACCOUNTS: Record<LedgerAccountCode, LedgerAccountDefinition> = {
  PSP_SAFEGUARDED_FUNDS_CONTROL: {
    code: "PSP_SAFEGUARDED_FUNDS_CONTROL",
    nameFr: "Fonds cantonnés PSP (Compte de contrôle miroir)",
    nameEn: "PSP Safeguarded Funds Control (Mirror Account)",
    normalSide: "DEBIT",
    currency: "EUR",
  },
  SEQUESTRE_PRINCIPAL_OBLIGATION: {
    code: "SEQUESTRE_PRINCIPAL_OBLIGATION",
    nameFr: "Obligation sur principal en séquestre",
    nameEn: "Séquestre Principal Obligation",
    normalSide: "CREDIT",
    currency: "EUR",
  },
};

export interface LedgerLineInput {
  accountCode: LedgerAccountCode;
  direction: LedgerEntryDirection;
  amountCents: number;
}

export interface LedgerEntryRecord extends LedgerLineInput {
  id: string;
  transactionId: string;
  sequestreId: string;
  milestoneId: string | null;
  currency: "EUR";
  createdAt: Date;
}

export interface LedgerTransactionMetadata {
  providerEventId?: string;
  providerReference?: string;
  paymentId?: string;
  milestoneId?: string;
  disputeId?: string;
  destinationReference?: string;
  reversesTransactionId?: string;
  reversesTransactionType?: LedgerTransactionType;
  reason?: string;
  correctionReason?: string;
}

export interface LedgerTransactionRecord {
  id: string;
  sequestreId: string;
  milestoneId: string | null;
  transactionType: LedgerTransactionType;
  originType: string;
  originId: string;
  description: string;
  currency: "EUR";
  reversesTransactionId: string | null;
  metadata: LedgerTransactionMetadata;
  createdAt: Date;
  entries: LedgerEntryRecord[];
}

export interface DerivedLedgerBalances {
  /** Debit-normal balance of PSP_SAFEGUARDED_FUNDS_CONTROL (minor units). */
  pspSafeguardedControlCents: number;
  /** Credit-normal balance of SEQUESTRE_PRINCIPAL_OBLIGATION (minor units). */
  sequestreObligationCents: number;
  /** Successfully funded principal not yet released or refunded. */
  securedPrincipalCents: number;
  /** Secured principal on approved milestones whose release has not yet been confirmed. */
  releasablePrincipalCents: number;
  /** Cumulative confirmed releases (not a current safeguarded balance). */
  releasedPrincipalCents: number;
  /** Cumulative confirmed refunds (not a current safeguarded balance). */
  refundedPrincipalCents: number;
  /** Cumulative confirmed fundings. */
  cumulativeFundedCents: number;
  /** True when total debits === total credits and control === obligation. */
  isBalanced: boolean;
}

/**
 * Validates that a set of journal lines is non-empty, uses positive integer cents,
 * only references the approved Stage 1 control chart of accounts (no Tango fee/revenue accounts),
 * and has exact debit === credit equality.
 */
export function validateBalancedJournalLines(lines: readonly LedgerLineInput[]): void {
  if (lines.length < 2) {
    throw new Error("A double-entry journal transaction requires at least two lines");
  }

  let totalDebit = 0;
  let totalCredit = 0;

  for (const line of lines) {
    if (!CHART_OF_ACCOUNTS[line.accountCode]) {
      throw new Error(
        `Invalid ledger account code "${String(
          line.accountCode
        )}". Stage 1 allows only PSP_SAFEGUARDED_FUNDS_CONTROL and SEQUESTRE_PRINCIPAL_OBLIGATION.`
      );
    }
    if (!Number.isInteger(line.amountCents) || line.amountCents <= 0) {
      throw new Error("Ledger line amountCents must be a positive integer in cents");
    }
    if (line.direction === "DEBIT") {
      totalDebit += line.amountCents;
    } else if (line.direction === "CREDIT") {
      totalCredit += line.amountCents;
    } else {
      throw new Error(`Invalid ledger direction: ${String(line.direction)}`);
    }
  }

  if (totalDebit !== totalCredit) {
    throw new Error(
      `Unbalanced ledger journal: total debits (${totalDebit}) !== total credits (${totalCredit})`
    );
  }
}

/**
 * Builds the canonical journal lines for a confirmed funding event:
 * Debit: PSP_SAFEGUARDED_FUNDS_CONTROL
 * Credit: SEQUESTRE_PRINCIPAL_OBLIGATION
 */
export function buildFundingConfirmedLines(amountCents: number): [LedgerLineInput, LedgerLineInput] {
  const lines: [LedgerLineInput, LedgerLineInput] = [
    {
      accountCode: "PSP_SAFEGUARDED_FUNDS_CONTROL",
      direction: "DEBIT",
      amountCents,
    },
    {
      accountCode: "SEQUESTRE_PRINCIPAL_OBLIGATION",
      direction: "CREDIT",
      amountCents,
    },
  ];
  validateBalancedJournalLines(lines);
  return lines;
}

/**
 * Builds the canonical journal lines for a confirmed milestone release:
 * Debit: SEQUESTRE_PRINCIPAL_OBLIGATION
 * Credit: PSP_SAFEGUARDED_FUNDS_CONTROL
 */
export function buildReleaseConfirmedLines(amountCents: number): [LedgerLineInput, LedgerLineInput] {
  const lines: [LedgerLineInput, LedgerLineInput] = [
    {
      accountCode: "SEQUESTRE_PRINCIPAL_OBLIGATION",
      direction: "DEBIT",
      amountCents,
    },
    {
      accountCode: "PSP_SAFEGUARDED_FUNDS_CONTROL",
      direction: "CREDIT",
      amountCents,
    },
  ];
  validateBalancedJournalLines(lines);
  return lines;
}

/**
 * Builds the canonical journal lines for a confirmed refund of secured principal:
 * Debit: SEQUESTRE_PRINCIPAL_OBLIGATION
 * Credit: PSP_SAFEGUARDED_FUNDS_CONTROL
 */
export function buildRefundConfirmedLines(amountCents: number): [LedgerLineInput, LedgerLineInput] {
  const lines: [LedgerLineInput, LedgerLineInput] = [
    {
      accountCode: "SEQUESTRE_PRINCIPAL_OBLIGATION",
      direction: "DEBIT",
      amountCents,
    },
    {
      accountCode: "PSP_SAFEGUARDED_FUNDS_CONTROL",
      direction: "CREDIT",
      amountCents,
    },
  ];
  validateBalancedJournalLines(lines);
  return lines;
}

/**
 * Builds compensating correction lines that reverse an existing immutable transaction's lines.
 */
export function buildCompensatingCorrectionLines(
  originalLines: readonly LedgerLineInput[]
): LedgerLineInput[] {
  const reversed: LedgerLineInput[] = originalLines.map((line) => ({
    accountCode: line.accountCode,
    direction: line.direction === "DEBIT" ? "CREDIT" : "DEBIT",
    amountCents: line.amountCents,
  }));
  validateBalancedJournalLines(reversed);
  return reversed;
}

export interface MilestoneBalanceContext {
  id: string;
  status: string;
  fundedCents: number;
  releasedCents: number;
  refundedCents: number;
}

/**
 * Computes derived balances and invariant checks from immutable ledger transactions
 * and milestone approval states.
 */
export function computeDerivedLedgerBalances(
  transactions: readonly LedgerTransactionRecord[],
  milestones: readonly MilestoneBalanceContext[] = []
): DerivedLedgerBalances {
  let controlDebits = 0;
  let controlCredits = 0;
  let obligationDebits = 0;
  let obligationCredits = 0;
  let allJournalDebits = 0;
  let allJournalCredits = 0;
  let hasChartV2Entries = false;

  let cumulativeFundedCents = 0;
  let releasedPrincipalCents = 0;
  let refundedPrincipalCents = 0;

  const txById = new Map<string, LedgerTransactionRecord>();
  for (const tx of transactions) {
    txById.set(tx.id, tx);
  }

  for (const tx of transactions) {
    const isV2Tx = tx.entries.some(
      (e) =>
        !CHART_OF_ACCOUNTS[e.accountCode as LedgerAccountCode] &&
        Boolean(
          CHART_V2_PRODUCTION_ACCOUNTS[
            e.accountCode as ProductionLedgerAccountCode
          ]
        )
    );

    if (isV2Tx) {
      hasChartV2Entries = true;
      validateProductionBalancedJournalLines(
        tx.entries as unknown as readonly ProductionJournalLineInput[],
        { feeCollectionApproved: true }
      );
    } else {
      validateBalancedJournalLines(tx.entries);
    }

    let txPrincipalAmount = 0;
    for (const entry of tx.entries) {
      if (entry.direction === "DEBIT") {
        allJournalDebits += entry.amountCents;
      } else {
        allJournalCredits += entry.amountCents;
      }

      const code = entry.accountCode as
        | LedgerAccountCode
        | ProductionLedgerAccountCode;

      if (
        code === "PSP_SAFEGUARDED_FUNDS_CONTROL" ||
        code === "PSP_SAFEGUARDED_PRINCIPAL_HOLD"
      ) {
        if (entry.direction === "DEBIT") {
          controlDebits += entry.amountCents;
          if (!isV2Tx) {
            txPrincipalAmount += entry.amountCents;
          }
        } else {
          controlCredits += entry.amountCents;
          if (!isV2Tx) {
            txPrincipalAmount += entry.amountCents;
          }
        }
      } else if (
        code === "SEQUESTRE_PRINCIPAL_OBLIGATION" ||
        code === "SEQUESTRE_PRINCIPAL_LIABILITY"
      ) {
        if (entry.direction === "DEBIT") {
          obligationDebits += entry.amountCents;
          if (isV2Tx) {
            txPrincipalAmount += entry.amountCents;
          }
        } else {
          obligationCredits += entry.amountCents;
          if (isV2Tx) {
            txPrincipalAmount += entry.amountCents;
          }
        }
      }
    }

    if (tx.transactionType === "FUNDING_CONFIRMED") {
      cumulativeFundedCents += txPrincipalAmount;
    } else if (tx.transactionType === "MILESTONE_RELEASE_CONFIRMED") {
      releasedPrincipalCents += txPrincipalAmount;
    } else if (tx.transactionType === "REFUND_CONFIRMED") {
      refundedPrincipalCents += txPrincipalAmount;
    } else if (tx.transactionType === "COMPENSATING_CORRECTION") {
      const reversedType =
        tx.metadata.reversesTransactionType ??
        (tx.reversesTransactionId
          ? txById.get(tx.reversesTransactionId)?.transactionType
          : undefined);
      if (reversedType === "FUNDING_CONFIRMED") {
        cumulativeFundedCents -= txPrincipalAmount;
      } else if (reversedType === "MILESTONE_RELEASE_CONFIRMED") {
        releasedPrincipalCents -= txPrincipalAmount;
      } else if (reversedType === "REFUND_CONFIRMED") {
        refundedPrincipalCents -= txPrincipalAmount;
      }
    }
  }

  // Debit-normal account balance = Debits - Credits
  const pspSafeguardedControlCents = controlDebits - controlCredits;
  // Credit-normal account balance = Credits - Debits
  const sequestreObligationCents = obligationCredits - obligationDebits;

  const isBalanced = hasChartV2Entries
    ? allJournalDebits === allJournalCredits &&
      sequestreObligationCents >= 0 &&
      pspSafeguardedControlCents >= sequestreObligationCents
    : allJournalDebits === allJournalCredits &&
      pspSafeguardedControlCents === sequestreObligationCents &&
      pspSafeguardedControlCents >= 0;

  const securedPrincipalCents = hasChartV2Entries
    ? sequestreObligationCents
    : pspSafeguardedControlCents;

  // Releasable principal: secured principal on approved milestones whose release has not yet been confirmed
  const releasablePrincipalCents = milestones.reduce((acc, m) => {
    if (m.status === "APPROVED" || m.status === "RELEASE_PENDING") {
      const unreleasedOnMilestone = Math.max(
        0,
        m.fundedCents - m.releasedCents - m.refundedCents
      );
      return acc + unreleasedOnMilestone;
    }
    return acc;
  }, 0);

  return {
    pspSafeguardedControlCents,
    sequestreObligationCents,
    securedPrincipalCents,
    releasablePrincipalCents,
    releasedPrincipalCents,
    refundedPrincipalCents,
    cumulativeFundedCents,
    isBalanced,
  };
}

/**
 * In-memory ledger book for deterministic unit testing and transaction staging.
 * Enforces immutability, balanced journals, non-negative safeguarded funds, and unique (originType, originId).
 */
export class InMemoryLedgerBook {
  private readonly transactions: LedgerTransactionRecord[] = [];
  private readonly originKeys = new Set<string>();

  postTransaction(params: {
    id?: string;
    sequestreId: string;
    milestoneId?: string | null;
    transactionType: LedgerTransactionType;
    originType: string;
    originId: string;
    description: string;
    reversesTransactionId?: string | null;
    metadata?: LedgerTransactionMetadata;
    lines: readonly LedgerLineInput[];
    createdAt?: Date;
  }): { transaction: LedgerTransactionRecord; duplicateIgnored: boolean } {
    const originKey = `${params.originType}:${params.originId}`;
    const existing = this.transactions.find(
      (t) => `${t.originType}:${t.originId}` === originKey
    );
    if (existing) {
      return { transaction: existing, duplicateIgnored: true };
    }

    validateBalancedJournalLines(params.lines);

    const createdAt = params.createdAt ?? new Date();
    const txId = params.id ?? crypto.randomUUID();
    const entries: LedgerEntryRecord[] = params.lines.map((line) => ({
      id: crypto.randomUUID(),
      transactionId: txId,
      sequestreId: params.sequestreId,
      milestoneId: params.milestoneId ?? null,
      accountCode: line.accountCode,
      direction: line.direction,
      amountCents: line.amountCents,
      currency: "EUR",
      createdAt,
    }));

    const candidateTx: LedgerTransactionRecord = {
      id: txId,
      sequestreId: params.sequestreId,
      milestoneId: params.milestoneId ?? null,
      transactionType: params.transactionType,
      originType: params.originType,
      originId: params.originId,
      description: params.description,
      currency: "EUR",
      reversesTransactionId: params.reversesTransactionId ?? null,
      metadata: params.metadata ?? {},
      createdAt,
      entries,
    };

    const nextTransactions = [
      ...this.transactions.filter((t) => t.sequestreId === params.sequestreId),
      candidateTx,
    ];
    const balances = computeDerivedLedgerBalances(nextTransactions);
    if (!balances.isBalanced || balances.securedPrincipalCents < 0) {
      throw new Error(
        `Ledger invariant violation: posting ${params.transactionType} would leave negative or unbalanced secured principal (${balances.securedPrincipalCents})`
      );
    }

    this.originKeys.add(originKey);
    this.transactions.push(candidateTx);
    return { transaction: candidateTx, duplicateIgnored: false };
  }

  getTransactions(sequestreId?: string): readonly LedgerTransactionRecord[] {
    if (!sequestreId) {
      return [...this.transactions];
    }
    return this.transactions.filter((t) => t.sequestreId === sequestreId);
  }

  getBalances(
    sequestreId?: string,
    milestones: readonly MilestoneBalanceContext[] = []
  ): DerivedLedgerBalances {
    const txs = this.getTransactions(sequestreId);
    return computeDerivedLedgerBalances(txs, milestones);
  }
}

export * from "./stage2-production-ledger";
