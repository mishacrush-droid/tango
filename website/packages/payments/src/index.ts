import crypto from "node:crypto";
import { z } from "zod";
import { type KycStatus, type PaymentStatus } from "@tango/domain";

export type PaymentMethodType = "CARD" | "SEPA_TRANSFER";

export type SimulatedFundingScenario =
  | "CARD_SUCCESS"
  | "CARD_FAILURE"
  | "SEPA_PENDING"
  | "SEPA_PENDING_THEN_SUCCESS"
  | "SEPA_FAILURE"
  | "EXPIRED_SESSION";

export const pspWebhookEventSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.enum([
    "payment.pending",
    "payment.succeeded",
    "payment.failed",
    "payment.expired",
    "release.succeeded",
    "release.failed",
    "refund.succeeded",
    "refund.failed",
    "kyc.updated",
  ]),
  providerReference: z.string().min(1),
  sequestreId: z.string().min(1),
  milestoneId: z.string().nullable().optional(),
  paymentId: z.string().nullable().optional(),
  disputeId: z.string().nullable().optional(),
  amountCents: z.number().int().nonnegative(),
  currency: z.literal("EUR"),
  paymentMethod: z.enum(["CARD", "SEPA_TRANSFER"]).optional(),
  failureReason: z.string().nullable().optional(),
  kycStatus: z
    .enum(["NOT_STARTED", "PENDING", "VERIFIED", "REJECTED"])
    .optional(),
  occurredAtIso: z.string(),
});

export type PspWebhookEventPayload = z.infer<typeof pspWebhookEventSchema>;

export interface SignedPspWebhookEnvelope {
  rawBody: string;
  signatureHeader: string;
  payloadHash: string;
  payload: PspWebhookEventPayload;
}

export interface CreateFundingSessionInput {
  sequestreId: string;
  milestoneId: string | null;
  paymentId: string;
  amountCents: number;
  currency: "EUR";
  method: PaymentMethodType;
  scenario: SimulatedFundingScenario;
}

export interface FundingSessionResult {
  providerReference: string;
  initialStatus: PaymentStatus;
  webhooksToEmit: SignedPspWebhookEnvelope[];
}

export interface CreateReleaseInstructionInput {
  sequestreId: string;
  milestoneId: string;
  amountCents: number;
  currency: "EUR";
  disputeId?: string | null;
  simulateFailure?: boolean;
}

export interface CreateRefundInstructionInput {
  sequestreId: string;
  milestoneId: string;
  paymentId?: string | null;
  disputeId?: string | null;
  amountCents: number;
  currency: "EUR";
  simulateFailure?: boolean;
}

export interface InstructionDispatchResult {
  providerReference: string;
  status: "PENDING_CONFIRMATION";
  confirmationWebhook: SignedPspWebhookEnvelope;
}

export interface PspProvider {
  readonly providerName: string;
  simulateKycOnboarding(params: {
    userId: string;
    sequestreId?: string;
    targetStatus: KycStatus;
  }): { providerAccountId: string; kycStatus: KycStatus };
  createFundingSession(input: CreateFundingSessionInput): FundingSessionResult;
  createReleaseInstruction(
    input: CreateReleaseInstructionInput
  ): InstructionDispatchResult;
  createRefundInstruction(
    input: CreateRefundInstructionInput
  ): InstructionDispatchResult;
  signWebhookPayload(payload: PspWebhookEventPayload): SignedPspWebhookEnvelope;
  verifyAndParseWebhook(
    rawBody: string,
    signatureHeader: string
  ): PspWebhookEventPayload;
}

export function computePayloadSha256(rawBody: string): string {
  return crypto.createHash("sha256").update(rawBody).digest("hex");
}

export function computeHmacSignature(
  rawBody: string,
  secret: string,
  timestampSec: number
): string {
  const signedContent = `${timestampSec}.${rawBody}`;
  const digest = crypto
    .createHmac("sha256", secret)
    .update(signedContent)
    .digest("hex");
  return `t=${timestampSec},v1=${digest}`;
}

export class SimulatedPspProvider implements PspProvider {
  public readonly providerName = "simulated-psp-stage1";
  private readonly webhookSecret: string;

  constructor(webhookSecret: string) {
    if (!webhookSecret || webhookSecret.length < 8) {
      throw new Error("SimulatedPspProvider requires a valid webhook secret");
    }
    this.webhookSecret = webhookSecret;
  }

  simulateKycOnboarding(params: {
    userId: string;
    sequestreId?: string;
    targetStatus: KycStatus;
  }): { providerAccountId: string; kycStatus: KycStatus } {
    const hash = crypto
      .createHash("sha256")
      .update(params.userId)
      .digest("hex")
      .slice(0, 12);
    return {
      providerAccountId: `sim_acct_${hash}`,
      kycStatus: params.targetStatus,
    };
  }

  signWebhookPayload(
    payload: PspWebhookEventPayload,
    timestampSec = Math.floor(Date.now() / 1000)
  ): SignedPspWebhookEnvelope {
    const validated = pspWebhookEventSchema.parse(payload);
    const rawBody = JSON.stringify(validated);
    const payloadHash = computePayloadSha256(rawBody);
    const signatureHeader = computeHmacSignature(
      rawBody,
      this.webhookSecret,
      timestampSec
    );
    return {
      rawBody,
      signatureHeader,
      payloadHash,
      payload: validated,
    };
  }

  verifyAndParseWebhook(
    rawBody: string,
    signatureHeader: string
  ): PspWebhookEventPayload {
    const parts = Object.fromEntries(
      signatureHeader.split(",").map((part) => {
        const [k, v] = part.trim().split("=");
        return [k ?? "", v ?? ""];
      })
    );
    const tStr = parts.t;
    const v1 = parts.v1;
    if (!tStr || !v1) {
      throw new Error("Invalid webhook signature header format");
    }
    const timestampSec = Number.parseInt(tStr, 10);
    if (!Number.isFinite(timestampSec)) {
      throw new Error("Invalid webhook timestamp");
    }
    const expectedHeader = computeHmacSignature(
      rawBody,
      this.webhookSecret,
      timestampSec
    );
    const expectedV1 = expectedHeader.split("v1=")[1] ?? "";

    const providedBuf = Buffer.from(v1, "utf8");
    const expectedBuf = Buffer.from(expectedV1, "utf8");
    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      throw new Error("Webhook HMAC signature verification failed");
    }

    const parsedJson: unknown = JSON.parse(rawBody);
    return pspWebhookEventSchema.parse(parsedJson);
  }

  createFundingSession(input: CreateFundingSessionInput): FundingSessionResult {
    const providerReference = `sim_pay_${input.paymentId.slice(0, 12)}_${input.scenario.toLowerCase()}`;
    const nowIso = new Date().toISOString();

    switch (input.scenario) {
      case "CARD_SUCCESS": {
        const evt = this.signWebhookPayload({
          eventId: `evt_pay_succ_${input.paymentId}`,
          eventType: "payment.succeeded",
          providerReference,
          sequestreId: input.sequestreId,
          milestoneId: input.milestoneId,
          paymentId: input.paymentId,
          amountCents: input.amountCents,
          currency: "EUR",
          paymentMethod: "CARD",
          occurredAtIso: nowIso,
        });
        return {
          providerReference,
          initialStatus: "PENDING",
          webhooksToEmit: [evt],
        };
      }

      case "CARD_FAILURE": {
        const evt = this.signWebhookPayload({
          eventId: `evt_pay_fail_${input.paymentId}`,
          eventType: "payment.failed",
          providerReference,
          sequestreId: input.sequestreId,
          milestoneId: input.milestoneId,
          paymentId: input.paymentId,
          amountCents: input.amountCents,
          currency: "EUR",
          paymentMethod: "CARD",
          failureReason:
            "Autorisation bancaire de test refusée (Fonds insuffisants / 3DS simulé échoué)",
          occurredAtIso: nowIso,
        });
        return {
          providerReference,
          initialStatus: "PENDING",
          webhooksToEmit: [evt],
        };
      }

      case "SEPA_PENDING": {
        const evtPending = this.signWebhookPayload({
          eventId: `evt_sepa_pend_${input.paymentId}`,
          eventType: "payment.pending",
          providerReference,
          sequestreId: input.sequestreId,
          milestoneId: input.milestoneId,
          paymentId: input.paymentId,
          amountCents: input.amountCents,
          currency: "EUR",
          paymentMethod: "SEPA_TRANSFER",
          occurredAtIso: nowIso,
        });
        return {
          providerReference,
          initialStatus: "PENDING",
          webhooksToEmit: [evtPending],
        };
      }

      case "SEPA_PENDING_THEN_SUCCESS": {
        const evtPending = this.signWebhookPayload({
          eventId: `evt_sepa_pend_${input.paymentId}`,
          eventType: "payment.pending",
          providerReference,
          sequestreId: input.sequestreId,
          milestoneId: input.milestoneId,
          paymentId: input.paymentId,
          amountCents: input.amountCents,
          currency: "EUR",
          paymentMethod: "SEPA_TRANSFER",
          occurredAtIso: nowIso,
        });
        const evtSucceeded = this.signWebhookPayload({
          eventId: `evt_sepa_succ_${input.paymentId}`,
          eventType: "payment.succeeded",
          providerReference,
          sequestreId: input.sequestreId,
          milestoneId: input.milestoneId,
          paymentId: input.paymentId,
          amountCents: input.amountCents,
          currency: "EUR",
          paymentMethod: "SEPA_TRANSFER",
          occurredAtIso: nowIso,
        });
        return {
          providerReference,
          initialStatus: "PENDING",
          webhooksToEmit: [evtPending, evtSucceeded],
        };
      }

      case "SEPA_FAILURE": {
        const evtFailed = this.signWebhookPayload({
          eventId: `evt_sepa_fail_${input.paymentId}`,
          eventType: "payment.failed",
          providerReference,
          sequestreId: input.sequestreId,
          milestoneId: input.milestoneId,
          paymentId: input.paymentId,
          amountCents: input.amountCents,
          currency: "EUR",
          paymentMethod: "SEPA_TRANSFER",
          failureReason:
            "Rejet virement SEPA simulé (Référence de rapprochement invalide)",
          occurredAtIso: nowIso,
        });
        return {
          providerReference,
          initialStatus: "PENDING",
          webhooksToEmit: [evtFailed],
        };
      }

      case "EXPIRED_SESSION": {
        const evtExpired = this.signWebhookPayload({
          eventId: `evt_pay_exp_${input.paymentId}`,
          eventType: "payment.expired",
          providerReference,
          sequestreId: input.sequestreId,
          milestoneId: input.milestoneId,
          paymentId: input.paymentId,
          amountCents: input.amountCents,
          currency: "EUR",
          paymentMethod: input.method,
          failureReason: "Session de paiement de démonstration expirée",
          occurredAtIso: nowIso,
        });
        return {
          providerReference,
          initialStatus: "PENDING",
          webhooksToEmit: [evtExpired],
        };
      }
    }
  }

  createReleaseInstruction(
    input: CreateReleaseInstructionInput
  ): InstructionDispatchResult {
    const suffix = `${input.milestoneId}_${input.amountCents}_${input.disputeId ?? "std"}`;
    const providerReference = `sim_rel_${crypto
      .createHash("sha256")
      .update(suffix)
      .digest("hex")
      .slice(0, 14)}`;
    const nowIso = new Date().toISOString();

    const confirmationWebhook = this.signWebhookPayload({
      eventId: `evt_rel_${input.simulateFailure ? "fail" : "succ"}_${providerReference}`,
      eventType: input.simulateFailure ? "release.failed" : "release.succeeded",
      providerReference,
      sequestreId: input.sequestreId,
      milestoneId: input.milestoneId,
      disputeId: input.disputeId ?? null,
      amountCents: input.amountCents,
      currency: "EUR",
      failureReason: input.simulateFailure
        ? "Échec simulé du virement sortant PSP (compte bénéficiaire en attente)"
        : null,
      occurredAtIso: nowIso,
    });

    return {
      providerReference,
      status: "PENDING_CONFIRMATION",
      confirmationWebhook,
    };
  }

  createRefundInstruction(
    input: CreateRefundInstructionInput
  ): InstructionDispatchResult {
    const suffix = `${input.milestoneId}_${input.amountCents}_${input.disputeId ?? "ref"}`;
    const providerReference = `sim_ref_${crypto
      .createHash("sha256")
      .update(suffix)
      .digest("hex")
      .slice(0, 14)}`;
    const nowIso = new Date().toISOString();

    const confirmationWebhook = this.signWebhookPayload({
      eventId: `evt_ref_${input.simulateFailure ? "fail" : "succ"}_${providerReference}`,
      eventType: input.simulateFailure ? "refund.failed" : "refund.succeeded",
      providerReference,
      sequestreId: input.sequestreId,
      milestoneId: input.milestoneId,
      paymentId: input.paymentId ?? null,
      disputeId: input.disputeId ?? null,
      amountCents: input.amountCents,
      currency: "EUR",
      failureReason: input.simulateFailure
        ? "Échec temporaire simulé du remboursement PSP"
        : null,
      occurredAtIso: nowIso,
    });

    return {
      providerReference,
      status: "PENDING_CONFIRMATION",
      confirmationWebhook,
    };
  }
}

export * from "./stage2-contracts";
export * from "./lemonway";
