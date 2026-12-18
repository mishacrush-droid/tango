import crypto from "node:crypto";
import type { ProviderAttemptStatus } from "@tango/domain";
import {
  type BankTransferInstructions,
  type CancelOrVoidPaymentInput,
  type CreateHostedCheckoutIntentInput,
  type DispatchPayoutInstructionInput,
  type DispatchRefundInstructionInput,
  type ProviderDispatchOutcome,
  type ProviderNeutralPaymentAdapter,
} from "../stage2-contracts";
import { LemonwayApiError, LemonwayRestV2Client } from "./lemonway-client";
import {
  LEMONWAY_DIRECTKIT_TX_STATUS,
  LEMONWAY_IBAN_STATUS,
  type LemonwayInstructionLegKind,
  type LemonwayInstructionLegStore,
} from "./lemonway-types";

export const DEFAULT_CARD_MAX_PER_INTENT_CENTS = 300_000; // €3,000.00 cap on CARD_CB

export function deriveLemonwayEscrowWalletId(sequestreId: string): string {
  const digest = crypto
    .createHash("sha256")
    .update(`tango-lw-escrow:${sequestreId}`)
    .digest("hex")
    .slice(0, 14)
    .toUpperCase();
  return `LW_ESC_${digest}`;
}

export function deriveLemonwayFreelancerWalletId(userId: string): string {
  const digest = crypto
    .createHash("sha256")
    .update(`tango-lw-beneficiary:${userId}`)
    .digest("hex")
    .slice(0, 14)
    .toUpperCase();
  return `LW_FRE_${digest}`;
}

export function formatIbanGroups(iban: string): string {
  return iban
    .replace(/\s+/g, "")
    .toUpperCase()
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

export function maskIbanForDisplay(rawIban: string): string {
  const compact = rawIban.replace(/\s+/g, "").toUpperCase();
  if (compact.length <= 8) return compact;
  return `${compact.slice(0, 4)} •••• •••• •••• ${compact.slice(-4)}`;
}

function parseNumericLemonwayTxId(ref: string | null | undefined): number | null {
  if (!ref) return null;
  const match = /(\d+)$/.exec(ref);
  if (!match?.[1]) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function mapDirectKitTxStatus(status: number): ProviderAttemptStatus {
  switch (status) {
    case LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED:
      return "SUCCEEDED";
    case LEMONWAY_DIRECTKIT_TX_STATUS.WAITING_FINALIZATION_OR_3DS:
      return "REQUIRES_ACTION";
    case LEMONWAY_DIRECTKIT_TX_STATUS.PENDING_OR_WAITING:
      return "PROCESSING";
    case LEMONWAY_DIRECTKIT_TX_STATUS.ERROR:
    case LEMONWAY_DIRECTKIT_TX_STATUS.CANCELLED:
    default:
      return "FAILED";
  }
}

function isUnknownOutcomeError(err: unknown): boolean {
  if (err instanceof LemonwayApiError) {
    return err.statusCode >= 500 || err.statusCode === 408 || err.statusCode === 429;
  }
  // Network timeout, socket hangup, DNS failure, etc.
  return true;
}

export interface LemonwayPaymentAdapterOptions {
  /** Maximum amount in EUR cents allowed on CARD_CB rail (default €3,000.00 = 300_000). */
  cardMaxPerIntentCents?: number;
  /** Durable DB leg store (`psp_instruction_legs`) preventing duplicate P2P/Money-Out on retry. */
  legStore?: LemonwayInstructionLegStore | null;
}

export class LemonwaySandboxPaymentAdapter
  implements ProviderNeutralPaymentAdapter
{
  public readonly adapterId = "lemonway-rest-v2";
  public readonly environment: "sandbox" | "live";
  public readonly cardMaxPerIntentCents: number;
  private readonly legStore: LemonwayInstructionLegStore | null;

  constructor(
    public readonly client: LemonwayRestV2Client,
    environment: "sandbox" | "live" = "sandbox",
    options?: LemonwayPaymentAdapterOptions
  ) {
    this.environment = environment;
    this.cardMaxPerIntentCents =
      options?.cardMaxPerIntentCents ?? DEFAULT_CARD_MAX_PER_INTENT_CENTS;
    this.legStore = options?.legStore ?? null;
  }

  private async runIdempotentLeg(params: {
    instructionId: string;
    sequestreId: string;
    legKind: LemonwayInstructionLegKind;
    idempotencyKey: string;
    amountCents: number;
    sourceAccountId: string | null;
    destinationAccountId: string | null;
    findExistingRemote: () => Promise<{
      providerLegRef: string;
      status: number;
    } | null>;
    executeRemote: () => Promise<{
      providerLegRef: string;
      status: number;
    }>;
  }): Promise<{ providerLegRef: string; status: number }> {
    const stored = await this.legStore?.getLeg(
      params.instructionId,
      params.legKind
    );
    if (stored?.status === "SUCCEEDED" && stored.providerLegRef) {
      return {
        providerLegRef: stored.providerLegRef,
        status: LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED,
      };
    }

    // Crash recovery: if a prior call succeeded at Lemonway before DB write committed,
    // adopt the existing remote transaction rather than double-executing.
    const remoteExisting = await params.findExistingRemote();
    if (
      remoteExisting &&
      (remoteExisting.status === LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED ||
        remoteExisting.status === LEMONWAY_DIRECTKIT_TX_STATUS.PENDING_OR_WAITING)
    ) {
      await this.legStore?.upsertLeg({
        instructionId: params.instructionId,
        sequestreId: params.sequestreId,
        legKind: params.legKind,
        idempotencyKey: params.idempotencyKey,
        amountCents: params.amountCents,
        sourceAccountId: params.sourceAccountId,
        destinationAccountId: params.destinationAccountId,
        providerLegRef: remoteExisting.providerLegRef,
        status:
          remoteExisting.status === LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED
            ? "SUCCEEDED"
            : "PENDING",
        failureMessage: null,
      });
      return remoteExisting;
    }

    await this.legStore?.upsertLeg({
      instructionId: params.instructionId,
      sequestreId: params.sequestreId,
      legKind: params.legKind,
      idempotencyKey: params.idempotencyKey,
      amountCents: params.amountCents,
      sourceAccountId: params.sourceAccountId,
      destinationAccountId: params.destinationAccountId,
      providerLegRef: stored?.providerLegRef ?? null,
      status: "PENDING",
      failureMessage: null,
    });

    let executed: { providerLegRef: string; status: number };
    try {
      executed = await params.executeRemote();
    } catch (err) {
      const unknown = isUnknownOutcomeError(err);
      await this.legStore?.upsertLeg({
        instructionId: params.instructionId,
        sequestreId: params.sequestreId,
        legKind: params.legKind,
        idempotencyKey: params.idempotencyKey,
        amountCents: params.amountCents,
        sourceAccountId: params.sourceAccountId,
        destinationAccountId: params.destinationAccountId,
        providerLegRef: stored?.providerLegRef ?? null,
        status: unknown ? "UNKNOWN_OUTCOME" : "FAILED",
        failureMessage: err instanceof Error ? err.message : "Lemonway leg failed",
      });
      throw err;
    }

    const mapped = mapDirectKitTxStatus(executed.status);
    await this.legStore?.upsertLeg({
      instructionId: params.instructionId,
      sequestreId: params.sequestreId,
      legKind: params.legKind,
      idempotencyKey: params.idempotencyKey,
      amountCents: params.amountCents,
      sourceAccountId: params.sourceAccountId,
      destinationAccountId: params.destinationAccountId,
      providerLegRef: executed.providerLegRef,
      status:
        mapped === "SUCCEEDED"
          ? "SUCCEEDED"
          : mapped === "FAILED"
            ? "FAILED"
            : "PENDING",
      failureMessage: null,
    });
    return executed;
  }

  async createHostedFundingAttempt(
    input: CreateHostedCheckoutIntentInput
  ): Promise<ProviderDispatchOutcome> {
    const nowIso = new Date().toISOString();
    const escrowWalletId =
      input.escrowWalletId ?? deriveLemonwayEscrowWalletId(input.sequestreId);
    const comment = `TANGO|INTENT:${input.intentId}|IDEMP:${input.idempotencyKey}|SEQ:${input.sequestreId}`;

    if (
      input.rail === "CARD_CB" &&
      input.amountCents > this.cardMaxPerIntentCents
    ) {
      return {
        providerReference: null,
        attemptStatus: "FAILED",
        hostedRedirectUrl: null,
        failureClassification: "INVALID_REQUEST",
        failureMessage: `Le paiement par carte bancaire est plafonné à ${(
          this.cardMaxPerIntentCents / 100
        ).toFixed(2)} € par opération (montant demandé : ${(
          input.amountCents / 100
        ).toFixed(2)} €). Utilisez le virement SEPA via IBAN virtuel dédié Lemonway.`,
        occurredAtIso: nowIso,
      };
    }

    try {
      await this.client.ensureEscrowAccount({
        escrowAccountId: escrowWalletId,
        sequestreId: input.sequestreId,
        payerEmail: input.payerEmail,
      });

      // Safe idempotency pre-check on retry
      const existingTxs = await this.client.findMoneyIns({
        accountId: escrowWalletId,
        transactionComment: input.idempotencyKey,
      });
      if (existingTxs.length > 0) {
        const latest = existingTxs[0]!;
        const attemptStatus = mapDirectKitTxStatus(latest.status);
        return {
          providerReference: `LW_MIN_${latest.id}`,
          attemptStatus,
          hostedRedirectUrl: latest.webKitToken
            ? this.client.buildWebKitCheckoutUrl(latest.webKitToken, "fr")
            : null,
          observedPspFeeCents: latest.pspFeeCents ?? null,
          failureClassification:
            attemptStatus === "FAILED" ? "INSUFFICIENT_FUNDS" : "NONE",
          failureMessage: latest.errorMessage ?? null,
          occurredAtIso: nowIso,
        };
      }

      if (input.rail === "CARD_CB") {
        const webinit = await this.client.createCardWebInit({
          accountId: escrowWalletId,
          totalAmountCents: input.amountCents,
          commissionAmountCents: 0,
          comment,
          returnUrl: input.hostedReturnUrl,
          cancelUrl: input.hostedCancelUrl,
          errorUrl: input.hostedCancelUrl,
          psuIp: input.psuIp,
          psuUserAgent: input.psuUserAgent,
        });

        return {
          providerReference: `LW_MIN_${webinit.transactionId}`,
          attemptStatus: "REQUIRES_ACTION",
          hostedRedirectUrl: this.client.buildWebKitCheckoutUrl(
            webinit.webKitToken,
            "fr"
          ),
          failureClassification: "NONE",
          failureMessage: null,
          occurredAtIso: nowIso,
        };
      }

      if (input.rail === "SEPA_CREDIT_TRANSFER") {
        const viban = await this.client.createDedicatedVirtualIban({
          accountId: escrowWalletId,
          country: "FR",
          comment,
          psuIp: input.psuIp,
          psuUserAgent: input.psuUserAgent,
        });

        const bankTransferInstructions: BankTransferInstructions = {
          iban: formatIbanGroups(viban.iban),
          bic: viban.bic,
          beneficiaryName: viban.holder,
          reference: viban.reconciliationCode ?? `TANGO-${escrowWalletId}`,
          bankName: viban.domiciliation,
        };

        return {
          providerReference: `LW_VIBAN_${viban.id}`,
          attemptStatus: "PROCESSING",
          hostedRedirectUrl: null,
          bankTransferInstructions,
          failureClassification: "NONE",
          failureMessage: null,
          occurredAtIso: nowIso,
        };
      }

      return {
        providerReference: null,
        attemptStatus: "FAILED",
        hostedRedirectUrl: null,
        failureClassification: "INVALID_REQUEST",
        failureMessage: `Unsupported Lemonway funding rail: ${input.rail}. Only CARD_CB (<= ${(
          this.cardMaxPerIntentCents / 100
        ).toFixed(2)} €) and SEPA_CREDIT_TRANSFER (Dedicated Virtual IBAN) are enabled.`,
        occurredAtIso: nowIso,
      };
    } catch (err) {
      if (isUnknownOutcomeError(err)) {
        return {
          providerReference: null,
          attemptStatus: "UNKNOWN_OUTCOME",
          hostedRedirectUrl: null,
          failureClassification: "PROVIDER_TIMEOUT_UNKNOWN",
          failureMessage:
            err instanceof Error ? err.message : "Lemonway funding timeout",
          occurredAtIso: nowIso,
        };
      }
      return {
        providerReference: null,
        attemptStatus: "FAILED",
        hostedRedirectUrl: null,
        failureClassification: "INVALID_REQUEST",
        failureMessage:
          err instanceof Error ? err.message : "Lemonway funding init failed",
        occurredAtIso: nowIso,
      };
    }
  }

  async dispatchReleasePayout(
    input: DispatchPayoutInstructionInput
  ): Promise<ProviderDispatchOutcome> {
    const nowIso = new Date().toISOString();
    const escrowWalletId =
      input.escrowWalletId ?? deriveLemonwayEscrowWalletId(input.sequestreId);
    const feeWalletId = input.feeWalletId ?? this.client.merchantScAccountId;
    const platformFeeCents = input.platformFeeCents ?? 0;

    try {
      const ibans = await this.client.getPayoutIbans(input.payeeProviderAccountId);
      const activeIban = ibans.find(
        (item) => item.status === LEMONWAY_IBAN_STATUS.ACTIVATED_FOR_PAYOUT
      );
      if (!activeIban) {
        return {
          providerReference: null,
          attemptStatus: "FAILED",
          hostedRedirectUrl: null,
          failureClassification: "ACCOUNT_RESTRICTED",
          failureMessage:
            "Aucun IBAN vérifié (Statut 5 Lemonway) n'est rattaché au portefeuille du prestataire.",
          occurredAtIso: nowIso,
        };
      }

      // Leg 1: Segregated Escrow Wallet -> Freelancer Payment Account (Net Principal Settlement)
      const netP2pTag = `TANGO|LEG:P2P_NET|INST:${input.instructionId}`;
      const netP2pLeg = await this.runIdempotentLeg({
        instructionId: input.instructionId,
        sequestreId: input.sequestreId,
        legKind: "P2P_NET_PRINCIPAL",
        idempotencyKey: `${input.idempotencyKey}:leg:P2P_NET_PRINCIPAL`,
        amountCents: input.amountCents,
        sourceAccountId: escrowWalletId,
        destinationAccountId: input.payeeProviderAccountId,
        findExistingRemote: async () => {
          const found = await this.client.findP2pTransfers({
            accountId: escrowWalletId,
            transactionComment: netP2pTag,
          });
          const match = found[0];
          return match
            ? { providerLegRef: `LW_P2P_${match.id}`, status: match.status }
            : null;
        },
        executeRemote: async () => {
          const res = await this.client.createP2pTransfer({
            debitAccountId: escrowWalletId,
            creditAccountId: input.payeeProviderAccountId,
            amountCents: input.amountCents,
            comment: `${netP2pTag}|MS:${input.milestoneId}`,
            psuIp: input.psuIp,
            psuUserAgent: input.psuUserAgent,
          });
          return {
            providerLegRef: `LW_P2P_${res.transaction.id}`,
            status: res.transaction.status,
          };
        },
      });

      // Leg 2: Segregated Escrow Wallet -> Tango Merchant Commission Wallet (SC)
      let feeP2pRef: string | null = null;
      if (platformFeeCents > 0) {
        const feeP2pTag = `TANGO|LEG:P2P_FEE|INST:${input.instructionId}`;
        const feeP2pLeg = await this.runIdempotentLeg({
          instructionId: input.instructionId,
          sequestreId: input.sequestreId,
          legKind: "P2P_PLATFORM_FEE",
          idempotencyKey: `${input.idempotencyKey}:leg:P2P_PLATFORM_FEE`,
          amountCents: platformFeeCents,
          sourceAccountId: escrowWalletId,
          destinationAccountId: feeWalletId,
          findExistingRemote: async () => {
            const found = await this.client.findP2pTransfers({
              accountId: escrowWalletId,
              transactionComment: feeP2pTag,
            });
            const match = found[0];
            return match
              ? { providerLegRef: `LW_P2P_${match.id}`, status: match.status }
              : null;
          },
          executeRemote: async () => {
            const res = await this.client.createP2pTransfer({
              debitAccountId: escrowWalletId,
              creditAccountId: feeWalletId,
              amountCents: platformFeeCents,
              comment: `${feeP2pTag}|MS:${input.milestoneId}`,
              psuIp: input.psuIp,
              psuUserAgent: input.psuUserAgent,
            });
            return {
              providerLegRef: `LW_P2P_${res.transaction.id}`,
              status: res.transaction.status,
            };
          },
        });
        feeP2pRef = feeP2pLeg.providerLegRef;
      }

      // Leg 3: Freelancer Payment Account -> External SEPA Bank Account (Money-Out)
      const payoutTag = `TANGO|PAYOUT:${input.instructionId}`;
      const netNumericId = parseNumericLemonwayTxId(netP2pLeg.providerLegRef);
      const feeNumericId = parseNumericLemonwayTxId(feeP2pRef);
      const moneyOutLeg = await this.runIdempotentLeg({
        instructionId: input.instructionId,
        sequestreId: input.sequestreId,
        legKind: "MONEY_OUT_PAYOUT",
        idempotencyKey: `${input.idempotencyKey}:leg:MONEY_OUT_PAYOUT`,
        amountCents: input.amountCents,
        sourceAccountId: input.payeeProviderAccountId,
        destinationAccountId: String(activeIban.id),
        findExistingRemote: async () => {
          const found = await this.client.findMoneyOuts({
            accountId: input.payeeProviderAccountId,
            transactionComment: payoutTag,
          });
          const match = found[0];
          return match
            ? { providerLegRef: `LW_MOUT_${match.id}`, status: match.status }
            : null;
        },
        executeRemote: async () => {
          const res = await this.client.createMoneyOut({
            accountId: input.payeeProviderAccountId,
            ibanId: activeIban.id,
            totalAmountCents: input.amountCents,
            comment: `${payoutTag}|P2P:${netNumericId ?? netP2pLeg.providerLegRef}${
              feeNumericId ? `|SC:${feeNumericId}` : ""
            }`,
            psuIp: input.psuIp,
            psuUserAgent: input.psuUserAgent,
          });
          return {
            providerLegRef: `LW_MOUT_${res.transaction.id}`,
            status: res.transaction.status,
          };
        },
      });

      const isImmediateSuccess =
        moneyOutLeg.status === LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED;
      const secondaryRef = feeP2pRef
        ? `${netP2pLeg.providerLegRef}|SC:${feeP2pRef}`
        : netP2pLeg.providerLegRef;

      return {
        providerReference: moneyOutLeg.providerLegRef,
        secondaryProviderReference: secondaryRef,
        attemptStatus: isImmediateSuccess ? "SUCCEEDED" : "PROCESSING",
        hostedRedirectUrl: null,
        failureClassification: "NONE",
        failureMessage: null,
        occurredAtIso: nowIso,
      };
    } catch (err) {
      if (isUnknownOutcomeError(err)) {
        return {
          providerReference: null,
          attemptStatus: "UNKNOWN_OUTCOME",
          hostedRedirectUrl: null,
          failureClassification: "PROVIDER_TIMEOUT_UNKNOWN",
          failureMessage:
            err instanceof Error ? err.message : "Lemonway payout timeout",
          occurredAtIso: nowIso,
        };
      }
      return {
        providerReference: null,
        attemptStatus: "FAILED",
        hostedRedirectUrl: null,
        failureClassification: "ACCOUNT_RESTRICTED",
        failureMessage:
          err instanceof Error ? err.message : "Lemonway release payout failed",
        occurredAtIso: nowIso,
      };
    }
  }

  async dispatchSourceRefund(
    input: DispatchRefundInstructionInput
  ): Promise<ProviderDispatchOutcome> {
    const nowIso = new Date().toISOString();
    const numericTxId = parseNumericLemonwayTxId(input.originalPaymentProviderRef);
    if (numericTxId === null) {
      return {
        providerReference: null,
        attemptStatus: "FAILED",
        hostedRedirectUrl: null,
        failureClassification: "INVALID_REQUEST",
        failureMessage: `Invalid Lemonway Money-In reference for refund: ${input.originalPaymentProviderRef}`,
        occurredAtIso: nowIso,
      };
    }

    const escrowWalletId =
      input.escrowWalletId ?? deriveLemonwayEscrowWalletId(input.sequestreId);
    const feeWalletId = input.feeWalletId ?? this.client.merchantScAccountId;
    const nonRefundablePspFeeCents = input.nonRefundablePspFeeCents ?? 0;

    try {
      // Leg R1: Refund net-of-PSP amount to original Money-In source
      const refundTag = `TANGO|REFUND:${input.instructionId}`;
      const refundLeg = await this.runIdempotentLeg({
        instructionId: input.instructionId,
        sequestreId: input.sequestreId,
        legKind: "REFUND_SOURCE",
        idempotencyKey: `${input.idempotencyKey}:leg:REFUND_SOURCE`,
        amountCents: input.amountCents,
        sourceAccountId: escrowWalletId,
        destinationAccountId: input.originalPaymentProviderRef,
        findExistingRemote: async () => {
          const found = await this.client.findRefunds({
            accountId: escrowWalletId,
            transactionComment: refundTag,
          });
          const match = found[0];
          return match
            ? { providerLegRef: `LW_REF_${match.id}`, status: match.status }
            : null;
        },
        executeRemote: async () => {
          const res = await this.client.refundMoneyIn({
            transactionId: numericTxId,
            amountToRefundCents: input.amountCents,
            comment: `${refundTag}|MS:${input.milestoneId}`,
            psuIp: input.psuIp,
            psuUserAgent: input.psuUserAgent,
          });
          return {
            providerLegRef: `LW_REF_${res.transaction.id}`,
            status: res.transaction.status,
          };
        },
      });

      // Leg R2: Sweep retained non-refundable PSP commission from escrow wallet -> SC
      // so the segregated escrow wallet zeroes out cleanly when all milestones settle.
      let feeRecoveryRef: string | null = null;
      if (nonRefundablePspFeeCents > 0) {
        const feeRecTag = `TANGO|LEG:PSP_FEE_REC|INST:${input.instructionId}`;
        const feeRecLeg = await this.runIdempotentLeg({
          instructionId: input.instructionId,
          sequestreId: input.sequestreId,
          legKind: "P2P_PSP_FEE_RECOVERY",
          idempotencyKey: `${input.idempotencyKey}:leg:P2P_PSP_FEE_RECOVERY`,
          amountCents: nonRefundablePspFeeCents,
          sourceAccountId: escrowWalletId,
          destinationAccountId: feeWalletId,
          findExistingRemote: async () => {
            const found = await this.client.findP2pTransfers({
              accountId: escrowWalletId,
              transactionComment: feeRecTag,
            });
            const match = found[0];
            return match
              ? { providerLegRef: `LW_P2P_${match.id}`, status: match.status }
              : null;
          },
          executeRemote: async () => {
            const res = await this.client.createP2pTransfer({
              debitAccountId: escrowWalletId,
              creditAccountId: feeWalletId,
              amountCents: nonRefundablePspFeeCents,
              comment: `${feeRecTag}|MS:${input.milestoneId}`,
              psuIp: input.psuIp,
              psuUserAgent: input.psuUserAgent,
            });
            return {
              providerLegRef: `LW_P2P_${res.transaction.id}`,
              status: res.transaction.status,
            };
          },
        });
        feeRecoveryRef = feeRecLeg.providerLegRef;
      }

      const isSucceeded =
        refundLeg.status === LEMONWAY_DIRECTKIT_TX_STATUS.SUCCEEDED;

      return {
        providerReference: refundLeg.providerLegRef,
        secondaryProviderReference: feeRecoveryRef,
        attemptStatus: isSucceeded ? "SUCCEEDED" : "PROCESSING",
        hostedRedirectUrl: null,
        observedPspFeeCents: nonRefundablePspFeeCents,
        failureClassification: "NONE",
        failureMessage: null,
        occurredAtIso: nowIso,
      };
    } catch (err) {
      if (isUnknownOutcomeError(err)) {
        return {
          providerReference: null,
          attemptStatus: "UNKNOWN_OUTCOME",
          hostedRedirectUrl: null,
          failureClassification: "PROVIDER_TIMEOUT_UNKNOWN",
          failureMessage:
            err instanceof Error ? err.message : "Lemonway refund timeout",
          occurredAtIso: nowIso,
        };
      }
      return {
        providerReference: null,
        attemptStatus: "FAILED",
        hostedRedirectUrl: null,
        failureClassification: "INVALID_REQUEST",
        failureMessage:
          err instanceof Error ? err.message : "Lemonway refund failed",
        occurredAtIso: nowIso,
      };
    }
  }

  async cancelOrVoidFundingAttempt(
    input: CancelOrVoidPaymentInput
  ): Promise<ProviderDispatchOutcome> {
    return {
      providerReference: input.providerReference,
      attemptStatus: "FAILED",
      hostedRedirectUrl: null,
      failureClassification: "NONE",
      failureMessage: `Lemonway checkout session voided locally: ${input.reason}`,
      occurredAtIso: new Date().toISOString(),
    };
  }

  async lookupAttemptOutcome(params: {
    idempotencyKey: string;
    providerReference: string | null;
    attemptKind?: "FUNDING" | "RELEASE" | "REFUND";
    escrowWalletId?: string | null;
  }): Promise<ProviderDispatchOutcome> {
    const nowIso = new Date().toISOString();
    const ref = params.providerReference ?? "";
    const numericId = parseNumericLemonwayTxId(ref);

    // 1. Release / Money-Out lookup
    if (ref.startsWith("LW_MOUT_") || params.attemptKind === "RELEASE") {
      const matches = await this.client.findMoneyOuts({
        transactionId: ref.startsWith("LW_MOUT_") ? numericId : null,
        transactionComment: ref.startsWith("LW_MOUT_")
          ? null
          : params.idempotencyKey,
      });
      if (matches.length === 0) {
        return {
          providerReference: params.providerReference,
          attemptStatus: "FAILED",
          hostedRedirectUrl: null,
          failureClassification: "NONE",
          failureMessage: "Money-Out not found at Lemonway; check per-leg state before retry",
          occurredAtIso: nowIso,
        };
      }
      const tx = matches[0]!;
      const attemptStatus = mapDirectKitTxStatus(tx.status);
      return {
        providerReference: `LW_MOUT_${tx.id}`,
        attemptStatus,
        hostedRedirectUrl: null,
        failureClassification:
          attemptStatus === "FAILED" ? "ACCOUNT_RESTRICTED" : "NONE",
        failureMessage: tx.errorMessage ?? null,
        occurredAtIso: nowIso,
      };
    }

    // 2. Refund lookup
    if (ref.startsWith("LW_REF_") || params.attemptKind === "REFUND") {
      const matches = await this.client.findRefunds({
        transactionId: ref.startsWith("LW_REF_") ? numericId : null,
        transactionComment: ref.startsWith("LW_REF_")
          ? null
          : params.idempotencyKey,
      });
      if (matches.length === 0) {
        return {
          providerReference: params.providerReference,
          attemptStatus: "FAILED",
          hostedRedirectUrl: null,
          failureClassification: "NONE",
          failureMessage: "Refund not found at Lemonway; safe to resume via leg store",
          occurredAtIso: nowIso,
        };
      }
      const tx = matches[0]!;
      const attemptStatus = mapDirectKitTxStatus(tx.status);
      return {
        providerReference: `LW_REF_${tx.id}`,
        attemptStatus,
        hostedRedirectUrl: null,
        failureClassification:
          attemptStatus === "FAILED" ? "INVALID_REQUEST" : "NONE",
        failureMessage: tx.errorMessage ?? null,
        occurredAtIso: nowIso,
      };
    }

    // 3. P2P transfer lookup
    if (ref.startsWith("LW_P2P_")) {
      const matches = await this.client.findP2pTransfers({
        transactionId: numericId,
      });
      if (matches.length === 0) {
        return {
          providerReference: params.providerReference,
          attemptStatus: "FAILED",
          hostedRedirectUrl: null,
          failureClassification: "NONE",
          failureMessage: "P2P transfer not found at Lemonway",
          occurredAtIso: nowIso,
        };
      }
      const tx = matches[0]!;
      const attemptStatus = mapDirectKitTxStatus(tx.status);
      return {
        providerReference: `LW_P2P_${tx.id}`,
        attemptStatus,
        hostedRedirectUrl: null,
        failureClassification:
          attemptStatus === "FAILED" ? "INVALID_REQUEST" : "NONE",
        failureMessage: null,
        occurredAtIso: nowIso,
      };
    }

    // 4. Funding / Money-In lookup (including Virtual IBAN settled wire lookup by wallet)
    const isVibanRef = ref.startsWith("LW_VIBAN_");
    const matches = await this.client.findMoneyIns({
      transactionId: !isVibanRef ? numericId : null,
      accountId: isVibanRef ? (params.escrowWalletId ?? null) : null,
      transactionComment:
        !isVibanRef && numericId !== null ? null : params.idempotencyKey,
    });

    if (matches.length === 0) {
      return {
        providerReference: params.providerReference,
        attemptStatus: isVibanRef ? "PROCESSING" : "FAILED",
        hostedRedirectUrl: null,
        failureClassification: "NONE",
        failureMessage: isVibanRef
          ? "Dedicated Virtual IBAN active; awaiting incoming SEPA Credit Transfer"
          : "Transaction not found at Lemonway; safe to re-initiate",
        occurredAtIso: nowIso,
      };
    }

    const tx = matches[0]!;
    const attemptStatus = mapDirectKitTxStatus(tx.status);
    return {
      providerReference: `LW_MIN_${tx.id}`,
      attemptStatus,
      hostedRedirectUrl: tx.webKitToken
        ? this.client.buildWebKitCheckoutUrl(tx.webKitToken, "fr")
        : null,
      observedPspFeeCents: tx.pspFeeCents ?? null,
      failureClassification:
        attemptStatus === "FAILED" ? "AUTHENTICATION_3DS_FAILED" : "NONE",
      failureMessage: tx.errorMessage ?? null,
      occurredAtIso: nowIso,
    };
  }
}
