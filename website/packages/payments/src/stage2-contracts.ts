import crypto from "node:crypto";
import { z } from "zod";
import type {
  ExtendedKycStatus,
  PaymentRail,
  ProviderAttemptStatus,
} from "@tango/domain";
import { computeHmacSignature } from "./index";

export class DecisionBlockedProviderError extends Error {
  public readonly decisionId: string;

  constructor(decisionId: string, capability: string) {
    super(
      `Capability "${capability}" is disabled (${decisionId} = BLOCKED_DECISION). Supply approved vendor decision and credentials before enabling.`
    );
    this.name = "DecisionBlockedProviderError";
    this.decisionId = decisionId;
  }
}

// -----------------------------------------------------------------------------
// 1. Provider-Neutral Payment Execution DTOs (Zero `scenario` fields!)
// Selected launch PSP: Lemonway (ACPR-licensed Payment Institution, CIB 16568).
// Live/sandbox adapters remain fail-closed behind D-PSP-001 until signed contract,
// REGAFI PSP-agent registration, and provider credentials are supplied.
// -----------------------------------------------------------------------------

export const SELECTED_LAUNCH_PSP_PROVIDER = "lemonway" as const;

export interface BankTransferInstructions {
  iban: string;
  bic: string;
  beneficiaryName: string;
  reference: string;
  bankName?: string | null;
}

export type ProductionPaymentRail =
  | "CARD_CB"
  | "SEPA_CREDIT_TRANSFER"
  | "SEPA_DIRECT_DEBIT";

export type FailureClassification =
  | "NONE"
  | "AUTHENTICATION_3DS_FAILED"
  | "INSUFFICIENT_FUNDS"
  | "MANDATE_INVALID"
  | "ACCOUNT_RESTRICTED"
  | "PROVIDER_TIMEOUT_UNKNOWN"
  | "INVALID_REQUEST"
  | "SEPA_RETURN_R_TRANSACTION"
  | "CARD_CHARGEBACK";

export interface CreateHostedCheckoutIntentInput {
  intentId: string;
  sequestreId: string;
  agreementVersion: number;
  amountCents: number;
  currency: "EUR";
  rail: ProductionPaymentRail;
  idempotencyKey: string;
  requestFingerprint: string;
  hostedReturnUrl: string;
  hostedCancelUrl: string;
  payerEmail: string;
  payeeProviderAccountId: string;
  /** Optional payer-side wallet/account ID (for wallet-based PSPs such as Lemonway). */
  payerProviderAccountId?: string | null;
  /** Optional segregated escrow/cantonment wallet ID holding funds until milestone release. */
  escrowWalletId?: string | null;
  /** Optional unearned client fee share (TTC cents) included in the upfront deposit. */
  clientFeeTtcCents?: number;
  /** Real end-user client IP forwarded as Lemonway `PSU-IP-Address`. */
  psuIp?: string;
  /** Real end-user User-Agent forwarded as Lemonway `PSU-User-Agent`. */
  psuUserAgent?: string;
}

export interface ProviderDispatchOutcome {
  providerReference: string | null;
  /** Secondary provider reference(s) for multi-leg settlements (e.g., P2P + SC fee refs). */
  secondaryProviderReference?: string | null;
  attemptStatus: ProviderAttemptStatus;
  hostedRedirectUrl: string | null;
  /** Populated for SEPA Credit Transfer / Virtual IBAN pay-ins where the client wires funds. */
  bankTransferInstructions?: BankTransferInstructions | null;
  /** Observed non-refundable PSP processing fee in cents when reported synchronously. */
  observedPspFeeCents?: number | null;
  failureClassification: FailureClassification;
  failureMessage: string | null;
  providerMandateRef?: string | null;
  occurredAtIso: string;
}

export interface DispatchPayoutInstructionInput {
  instructionId: string;
  sequestreId: string;
  milestoneId: string;
  amountCents: number;
  currency: "EUR";
  payeeProviderAccountId: string;
  /** Segregated escrow wallet from which the 2-step P2P transfer + SEPA Money-Out originates. */
  escrowWalletId?: string | null;
  /** Earned platform commission (TTC cents) transferred atomically to Tango's fee wallet on release. */
  platformFeeCents?: number;
  /** Destination platform commission wallet ID (e.g., Lemonway SC fee wallet). */
  feeWalletId?: string | null;
  idempotencyKey: string;
  requestFingerprint: string;
  psuIp?: string;
  psuUserAgent?: string;
}

export interface DispatchRefundInstructionInput {
  instructionId: string;
  sequestreId: string;
  milestoneId: string;
  originalPaymentProviderRef: string;
  /** Net refund amount returned to the client (gross funded minus nonRefundablePspFeeCents). */
  amountCents: number;
  /** Actual non-refundable PSP commission retained/deducted per CGU (default 0). */
  nonRefundablePspFeeCents?: number;
  /** Segregated escrow wallet holding the funds to be refunded. */
  escrowWalletId?: string | null;
  /** Destination merchant wallet (e.g., Lemonway SC) receiving the swept non-refundable PSP fee. */
  feeWalletId?: string | null;
  currency: "EUR";
  idempotencyKey: string;
  requestFingerprint: string;
  psuIp?: string;
  psuUserAgent?: string;
}

export interface CancelOrVoidPaymentInput {
  intentId: string;
  providerReference: string;
  idempotencyKey: string;
  reason: string;
}

export interface ProviderNeutralPaymentAdapter {
  readonly adapterId: string;
  readonly environment: "simulated" | "sandbox" | "live";
  createHostedFundingAttempt(
    input: CreateHostedCheckoutIntentInput
  ): Promise<ProviderDispatchOutcome>;
  dispatchReleasePayout(
    input: DispatchPayoutInstructionInput
  ): Promise<ProviderDispatchOutcome>;
  dispatchSourceRefund(
    input: DispatchRefundInstructionInput
  ): Promise<ProviderDispatchOutcome>;
  cancelOrVoidFundingAttempt(
    input: CancelOrVoidPaymentInput
  ): Promise<ProviderDispatchOutcome>;
  lookupAttemptOutcome(params: {
    idempotencyKey: string;
    providerReference: string | null;
    attemptKind?: "FUNDING" | "RELEASE" | "REFUND";
    escrowWalletId?: string | null;
  }): Promise<ProviderDispatchOutcome>;
}

/**
 * Default production/sandbox placeholder adapter when D-PSP-001 is BLOCKED_DECISION.
 * Never invents vendor API calls; fails closed with DecisionBlockedProviderError.
 */
export class GatedBlockedPaymentAdapter implements ProviderNeutralPaymentAdapter {
  public readonly adapterId = "unselected-psp-blocked";
  public readonly environment: "sandbox" | "live";

  constructor(environment: "sandbox" | "live" = "sandbox") {
    this.environment = environment;
  }

  async createHostedFundingAttempt(): Promise<ProviderDispatchOutcome> {
    throw new DecisionBlockedProviderError("D-PSP-001", "createHostedFundingAttempt");
  }

  async dispatchReleasePayout(): Promise<ProviderDispatchOutcome> {
    throw new DecisionBlockedProviderError("D-PSP-001", "dispatchReleasePayout");
  }

  async dispatchSourceRefund(): Promise<ProviderDispatchOutcome> {
    throw new DecisionBlockedProviderError("D-PSP-001", "dispatchSourceRefund");
  }

  async cancelOrVoidFundingAttempt(): Promise<ProviderDispatchOutcome> {
    throw new DecisionBlockedProviderError("D-PSP-001", "cancelOrVoidFundingAttempt");
  }

  async lookupAttemptOutcome(): Promise<ProviderDispatchOutcome> {
    throw new DecisionBlockedProviderError("D-PSP-001", "lookupAttemptOutcome");
  }
}

/**
 * Vendor-neutral conformance test double used ONLY in automated Stage 2 tests
 * to exercise hosted redirects, timeouts/UNKNOWN_OUTCOME, idempotency lookup,
 * provider cancellation, multi-source refunds, and crash recovery without naming a vendor.
 */
export class DeterministicNeutralTestPaymentAdapter
  implements ProviderNeutralPaymentAdapter
{
  public readonly adapterId = "neutral-conformance-test-adapter";
  public readonly environment = "simulated" as const;
  private readonly outcomesByIdempotencyKey = new Map<
    string,
    ProviderDispatchOutcome
  >();
  private nextFaultMode:
    | "NONE"
    | "TIMEOUT_AFTER_ACCEPTANCE"
    | "TIMEOUT_BEFORE_ACCEPTANCE"
    | "DECLINE" = "NONE";
  public dispatchCallCount = 0;

  setNextFaultMode(
    mode:
      | "NONE"
      | "TIMEOUT_AFTER_ACCEPTANCE"
      | "TIMEOUT_BEFORE_ACCEPTANCE"
      | "DECLINE"
  ): void {
    this.nextFaultMode = mode;
  }

  async createHostedFundingAttempt(
    input: CreateHostedCheckoutIntentInput
  ): Promise<ProviderDispatchOutcome> {
    this.dispatchCallCount += 1;
    const existing = this.outcomesByIdempotencyKey.get(input.idempotencyKey);
    if (existing) return existing;

    const mode = this.nextFaultMode;
    this.nextFaultMode = "NONE";
    const nowIso = new Date().toISOString();

    if (mode === "TIMEOUT_BEFORE_ACCEPTANCE") {
      return {
        providerReference: null,
        attemptStatus: "UNKNOWN_OUTCOME",
        hostedRedirectUrl: null,
        failureClassification: "PROVIDER_TIMEOUT_UNKNOWN",
        failureMessage: "Provider network timeout prior to deterministic response",
        occurredAtIso: nowIso,
      };
    }

    const providerReference = `pnp_pay_${crypto
      .createHash("sha256")
      .update(input.idempotencyKey)
      .digest("hex")
      .slice(0, 14)}`;

    if (mode === "TIMEOUT_AFTER_ACCEPTANCE") {
      // Provider recorded it internally, so lookupAttemptOutcome will find it!
      this.outcomesByIdempotencyKey.set(input.idempotencyKey, {
        providerReference,
        attemptStatus: "REQUIRES_ACTION",
        hostedRedirectUrl: `https://hosted-psp.example.test/checkout/${providerReference}`,
        failureClassification: "NONE",
        failureMessage: null,
        occurredAtIso: nowIso,
      });
      return {
        providerReference: null,
        attemptStatus: "UNKNOWN_OUTCOME",
        hostedRedirectUrl: null,
        failureClassification: "PROVIDER_TIMEOUT_UNKNOWN",
        failureMessage: "Socket closed before response headers received",
        occurredAtIso: nowIso,
      };
    }

    if (mode === "DECLINE") {
      const declined: ProviderDispatchOutcome = {
        providerReference,
        attemptStatus: "FAILED",
        hostedRedirectUrl: null,
        failureClassification: "INSUFFICIENT_FUNDS",
        failureMessage: "Card/rail authorization declined",
        occurredAtIso: nowIso,
      };
      this.outcomesByIdempotencyKey.set(input.idempotencyKey, declined);
      return declined;
    }

    const outcome: ProviderDispatchOutcome = {
      providerReference,
      attemptStatus:
        input.rail === "CARD_CB" ? "REQUIRES_ACTION" : "PROCESSING",
      hostedRedirectUrl: `https://hosted-psp.example.test/checkout/${providerReference}`,
      failureClassification: "NONE",
      failureMessage: null,
      providerMandateRef:
        input.rail === "SEPA_DIRECT_DEBIT"
          ? `mnd_${providerReference.slice(-8)}`
          : null,
      occurredAtIso: nowIso,
    };
    this.outcomesByIdempotencyKey.set(input.idempotencyKey, outcome);
    return outcome;
  }

  async dispatchReleasePayout(
    input: DispatchPayoutInstructionInput
  ): Promise<ProviderDispatchOutcome> {
    this.dispatchCallCount += 1;
    const existing = this.outcomesByIdempotencyKey.get(input.idempotencyKey);
    if (existing) return existing;

    const mode = this.nextFaultMode;
    this.nextFaultMode = "NONE";
    const nowIso = new Date().toISOString();

    if (mode === "TIMEOUT_BEFORE_ACCEPTANCE") {
      return {
        providerReference: null,
        attemptStatus: "UNKNOWN_OUTCOME",
        hostedRedirectUrl: null,
        failureClassification: "PROVIDER_TIMEOUT_UNKNOWN",
        failureMessage: "Payout dispatch timed out",
        occurredAtIso: nowIso,
      };
    }

    const providerReference = `pnp_rel_${crypto
      .createHash("sha256")
      .update(input.idempotencyKey)
      .digest("hex")
      .slice(0, 14)}`;

    if (mode === "DECLINE") {
      const failed: ProviderDispatchOutcome = {
        providerReference,
        attemptStatus: "FAILED",
        hostedRedirectUrl: null,
        failureClassification: "ACCOUNT_RESTRICTED",
        failureMessage: "Destination payout account restricted",
        occurredAtIso: nowIso,
      };
      this.outcomesByIdempotencyKey.set(input.idempotencyKey, failed);
      return failed;
    }

    const outcome: ProviderDispatchOutcome = {
      providerReference,
      attemptStatus: "PROCESSING",
      hostedRedirectUrl: null,
      failureClassification: "NONE",
      failureMessage: null,
      occurredAtIso: nowIso,
    };
    this.outcomesByIdempotencyKey.set(input.idempotencyKey, outcome);
    return outcome;
  }

  async dispatchSourceRefund(
    input: DispatchRefundInstructionInput
  ): Promise<ProviderDispatchOutcome> {
    this.dispatchCallCount += 1;
    const existing = this.outcomesByIdempotencyKey.get(input.idempotencyKey);
    if (existing) return existing;

    const mode = this.nextFaultMode;
    this.nextFaultMode = "NONE";
    const nowIso = new Date().toISOString();

    const providerReference = `pnp_ref_${crypto
      .createHash("sha256")
      .update(input.idempotencyKey)
      .digest("hex")
      .slice(0, 14)}`;

    if (mode === "DECLINE") {
      const failed: ProviderDispatchOutcome = {
        providerReference,
        attemptStatus: "FAILED",
        hostedRedirectUrl: null,
        failureClassification: "INVALID_REQUEST",
        failureMessage: "Source refund leg rejected",
        occurredAtIso: nowIso,
      };
      this.outcomesByIdempotencyKey.set(input.idempotencyKey, failed);
      return failed;
    }

    const outcome: ProviderDispatchOutcome = {
      providerReference,
      attemptStatus: "PROCESSING",
      hostedRedirectUrl: null,
      failureClassification: "NONE",
      failureMessage: null,
      occurredAtIso: nowIso,
    };
    this.outcomesByIdempotencyKey.set(input.idempotencyKey, outcome);
    return outcome;
  }

  async cancelOrVoidFundingAttempt(
    input: CancelOrVoidPaymentInput
  ): Promise<ProviderDispatchOutcome> {
    this.dispatchCallCount += 1;
    return {
      providerReference: input.providerReference,
      attemptStatus: "FAILED",
      hostedRedirectUrl: null,
      failureClassification: "NONE",
      failureMessage: `Cancelled at provider: ${input.reason}`,
      occurredAtIso: new Date().toISOString(),
    };
  }

  async lookupAttemptOutcome(params: {
    idempotencyKey: string;
    providerReference: string | null;
  }): Promise<ProviderDispatchOutcome> {
    const found = this.outcomesByIdempotencyKey.get(params.idempotencyKey);
    if (found) return found;
    return {
      providerReference: params.providerReference,
      attemptStatus: "FAILED",
      hostedRedirectUrl: null,
      failureClassification: "NONE",
      failureMessage: "Not found at provider; safe to create replacement attempt",
      occurredAtIso: new Date().toISOString(),
    };
  }
}

// -----------------------------------------------------------------------------
// 2. Separate KYC/KYB/AML Provider Contract (Package 6)
// -----------------------------------------------------------------------------

export interface KycAccountSnapshot {
  providerAccountId: string;
  verificationSessionId: string | null;
  status: ExtendedKycStatus;
  requirements: string[];
  reasonCodes: string[];
  canAcceptClientFunding: boolean;
  canReceiveFreelancerPayout: boolean;
  verifiedAtIso: string | null;
  expiresAtIso: string | null;
  retrievedAtIso: string;
}

export interface KycProvider {
  readonly providerName: string;
  createHostedOnboardingSession(params: {
    userId: string;
    businessSiret: string;
    returnUrl: string;
  }): Promise<{
    providerAccountId: string;
    verificationSessionId: string;
    hostedOnboardingUrl: string;
    status: ExtendedKycStatus;
  }>;
  retrieveAccountCapabilities(params: {
    providerAccountId: string;
  }): Promise<KycAccountSnapshot>;
}

export class SimulatedKycProvider implements KycProvider {
  public readonly providerName = "simulated-kyc-stage1";
  private readonly store = new Map<string, KycAccountSnapshot>();

  setSimulatedAccountState(snapshot: KycAccountSnapshot): void {
    this.store.set(snapshot.providerAccountId, snapshot);
  }

  async createHostedOnboardingSession(params: {
    userId: string;
    businessSiret: string;
    returnUrl: string;
  }) {
    const hash = crypto
      .createHash("sha256")
      .update(params.userId)
      .digest("hex")
      .slice(0, 12);
    const providerAccountId = `sim_acct_${hash}`;
    const verificationSessionId = `sim_kycsess_${hash}`;
    const nowIso = new Date().toISOString();
    this.store.set(providerAccountId, {
      providerAccountId,
      verificationSessionId,
      status: "PENDING",
      requirements: params.businessSiret ? [] : ["KBIS_OR_INSEE_EXTRACT"],
      reasonCodes: [],
      canAcceptClientFunding: false,
      canReceiveFreelancerPayout: false,
      verifiedAtIso: null,
      expiresAtIso: null,
      retrievedAtIso: nowIso,
    });
    return {
      providerAccountId,
      verificationSessionId,
      hostedOnboardingUrl: `${params.returnUrl}?simulated_kyc_session=${verificationSessionId}`,
      status: "PENDING" as const,
    };
  }

  async retrieveAccountCapabilities(params: {
    providerAccountId: string;
  }): Promise<KycAccountSnapshot> {
    const existing = this.store.get(params.providerAccountId);
    if (existing) {
      return { ...existing, retrievedAtIso: new Date().toISOString() };
    }
    const isSimulatedVerified = params.providerAccountId.startsWith("sim_acct_");
    return {
      providerAccountId: params.providerAccountId,
      verificationSessionId: null,
      status: isSimulatedVerified ? "VERIFIED" : "NOT_STARTED",
      requirements: [],
      reasonCodes: [],
      canAcceptClientFunding: isSimulatedVerified,
      canReceiveFreelancerPayout: isSimulatedVerified,
      verifiedAtIso: isSimulatedVerified ? new Date().toISOString() : null,
      expiresAtIso: null,
      retrievedAtIso: new Date().toISOString(),
    };
  }
}

export class GatedBlockedKycProvider implements KycProvider {
  public readonly providerName = "unselected-kyc-blocked";

  async createHostedOnboardingSession(): Promise<never> {
    throw new DecisionBlockedProviderError("D-PSP-001", "createHostedOnboardingSession");
  }

  async retrieveAccountCapabilities(): Promise<never> {
    throw new DecisionBlockedProviderError("D-PSP-001", "retrieveAccountCapabilities");
  }
}

// -----------------------------------------------------------------------------
// 3. Canonical Stage 2 Webhook Verification, Key Rotation & Non-Poisoning IDs
// -----------------------------------------------------------------------------

export const canonicalProviderEventSchema = z.object({
  eventId: z.string().min(1),
  eventType: z.enum([
    "payment.requires_action",
    "payment.pending",
    "payment.authorized",
    "payment.succeeded",
    "payment.failed",
    "payment.expired",
    "payment.cancelled",
    "payment.chargeback",
    "payment.sepa_return",
    "release.pending",
    "release.succeeded",
    "release.failed",
    "release.returned",
    "refund.pending",
    "refund.succeeded",
    "refund.failed",
    "kyc.capabilities_updated",
  ]),
  environment: z.enum(["simulated", "sandbox", "live"]).default("simulated"),
  providerAccountId: z.string().nullable().optional(),
  providerReference: z.string().min(1),
  sequestreId: z.string().nullable().optional(),
  milestoneId: z.string().nullable().optional(),
  paymentId: z.string().nullable().optional(),
  instructionId: z.string().nullable().optional(),
  disputeId: z.string().nullable().optional(),
  amountCents: z.number().int().nonnegative().default(0),
  currency: z.literal("EUR").default("EUR"),
  rail: z
    .enum([
      "SIMULATED_CARD",
      "SIMULATED_SEPA",
      "CARD_CB",
      "SEPA_CREDIT_TRANSFER",
      "SEPA_DIRECT_DEBIT",
    ])
    .optional(),
  kycStatus: z
    .enum([
      "NOT_STARTED",
      "REQUIRES_INPUT",
      "PENDING",
      "MANUAL_REVIEW",
      "VERIFIED",
      "REJECTED",
      "RESTRICTED",
      "SUSPENDED",
      "PAYOUT_DISABLED",
    ])
    .optional(),
  kycRequirements: z.array(z.string()).optional(),
  failureReason: z.string().nullable().optional(),
  occurredAtIso: z.string(),
  settlementValueDateIso: z.string().nullable().optional(),
});

export type CanonicalProviderEvent = z.infer<typeof canonicalProviderEventSchema>;

export function signWebhookWithKeyId(params: {
  rawBody: string;
  secret: string;
  keyId?: string;
  timestampSec?: number;
}): string {
  const ts = params.timestampSec ?? Math.floor(Date.now() / 1000);
  const base = computeHmacSignature(params.rawBody, params.secret, ts);
  if (params.keyId) {
    return `${base},kid=${params.keyId}`;
  }
  return base;
}

export function verifyWebhookWithKeyRotation(params: {
  rawBody: string;
  signatureHeader: string;
  activeSecret: string;
  previousSecret?: string;
  toleranceSeconds?: number;
  enforceTimestampWindow?: boolean;
  expectedEnvironment?: "simulated" | "sandbox" | "live";
  nowSec?: number;
}): { verifiedKeySlot: "active" | "previous"; timestampSec: number } {
  const parts = Object.fromEntries(
    params.signatureHeader.split(",").map((part) => {
      const idx = part.indexOf("=");
      if (idx === -1) return ["", ""];
      return [part.slice(0, idx).trim(), part.slice(idx + 1).trim()];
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

  if (params.enforceTimestampWindow) {
    const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
    const tolerance = params.toleranceSeconds ?? 300;
    if (Math.abs(nowSec - timestampSec) > tolerance) {
      throw new Error(
        `Webhook timestamp outside replay tolerance window (${tolerance}s)`
      );
    }
  }

  const candidateSecrets: Array<{ slot: "active" | "previous"; secret: string }> = [
    { slot: "active", secret: params.activeSecret },
  ];
  if (params.previousSecret && params.previousSecret.length >= 8) {
    candidateSecrets.push({ slot: "previous", secret: params.previousSecret });
  }

  const providedBuf = Buffer.from(v1, "utf8");
  let matchedSlot: "active" | "previous" | null = null;

  for (const candidate of candidateSecrets) {
    const expectedHeader = computeHmacSignature(
      params.rawBody,
      candidate.secret,
      timestampSec
    );
    const expectedV1 = expectedHeader.split("v1=")[1] ?? "";
    const expectedBuf = Buffer.from(expectedV1, "utf8");
    if (
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      matchedSlot = candidate.slot;
      break;
    }
  }

  if (!matchedSlot) {
    throw new Error("Webhook HMAC signature verification failed across active/previous keys");
  }

  return { verifiedKeySlot: matchedSlot, timestampSec };
}

/**
 * Generates a body-derived rejection identifier so unverified or forged webhooks
 * never occupy or poison valid provider `eventId` entries in `webhook_inbox`.
 */
export function computeWebhookRejectionId(
  rawBody: string,
  signatureHeader: string
): string {
  const hash = crypto
    .createHash("sha256")
    .update(`${signatureHeader}|${rawBody}`)
    .digest("hex")
    .slice(0, 32);
  return `whrej_${hash}`;
}

export function mapRailFromMethod(method: "CARD" | "SEPA_TRANSFER"): PaymentRail {
  return method === "CARD" ? "SIMULATED_CARD" : "SIMULATED_SEPA";
}

/**
 * Minimal Lemonway REST v2 POST webhook notification envelope scaffold.
 * Used as a typed boundary for the future D-PSP-001 Lemonway adapter; live verification
 * requires an authenticated signature/secret header and authoritative state fetch.
 */
export const lemonwayWebhookNotificationSchema = z.object({
  NotifCategory: z.union([z.string(), z.number()]).optional(),
  EventId: z.string().min(1).optional(),
  IdTransaction: z.union([z.string(), z.number()]).optional(),
  ExtId: z.string().optional(),
  Status: z.union([z.string(), z.number()]).optional(),
  Amount: z.string().optional(),
  Date: z.union([z.string(), z.number()]).optional(),
});

export type LemonwayWebhookNotification = z.infer<
  typeof lemonwayWebhookNotificationSchema
>;
