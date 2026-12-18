import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  EmergencyStopBlockedError,
  getValidatedRuntimeCapabilities,
  redactSensitiveFields,
  redactSensitiveString,
  UnsafeRuntimeConfigurationError,
} from "@tango/config";
import {
  assertStaffActionAuthorized,
  DualControlMakerCheckerError,
  StepUpAuthenticationRequiredError,
} from "@tango/domain";
import {
  buildImmutableFeeQuoteSnapshot,
  buildProductionFundingJournalLines,
  buildProductionRefundJournalLines,
  buildProductionReleaseJournalLines,
  validateProductionBalancedJournalLines,
} from "@tango/ledger";
import {
  DecisionBlockedProviderError,
  signWebhookWithKeyId,
} from "@tango/payments";
import {
  LegalHoldDeletionBlockedError,
  safeExtractDocumentText,
  StorageIntegrityTamperError,
  StorageQuarantineBlockedError,
} from "@tango/storage";
import {
  AuthorizationError,
  DEMO_PERSONAS,
  feeQuotes,
  fundingReservations,
  generateRandomToken,
  IdempotencyConflictError,
  ledgerEntries,
  ledgerTransactions,
  milestones,
  outboxEvents,
  paymentIntents,
  payments,
  pspInstructions,
  ReconciliationHoldBlockedError,
  reconciliationExceptions,
  sequestres,
  sessions,
  StaleWorkerFenceError,
  UnknownOutcomeLookupRequiredError,
  ValidationError,
  webhookInbox,
  webhookRejections,
} from "@tango/db";
import { createIsolatedStage2TestHarness } from "@tango/testing";

async function createAcceptedSequestreFixture(
  harness: Awaited<ReturnType<typeof createIsolatedStage2TestHarness>>,
  totalEuros = 10_000
) {
  const client = await harness.stage1.createOrUpdateClient({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    name: "Marc Delacroix",
    companyName: "Atelier Lumière SAS",
    email: "marc.delacroix@atelier-lumiere.fr",
  });

  const m1 = Math.round(totalEuros * 0.3 * 100);
  const m2 = Math.round(totalEuros * 0.4 * 100);
  const m3 = totalEuros * 100 - m1 - m2;

  const created = await harness.stage1.createSequestre({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    clientId: client.id,
    title: "Refonte Design Système B2B",
    description: "Audit UX, tokens Figma, documentation composants.",
    deliverableScope: "Design et intégration Figma.",
    totalAmountCents: totalEuros * 100,
    fundingMode: "ACOMPTE_30",
    depositBps: 3000,
    feeBearer: "SPLIT_50_50",
    milestones: [
      {
        label: "Jalon 1 — Audit & Architecture",
        description: "Audit UX",
        amountCents: m1,
        dueRule: "J+10",
        dueDate: null,
        acceptanceCriteria: ["Rapport PDF d'audit UX", "Arborescence validée"],
      },
      {
        label: "Jalon 2 — Système de Design Figma",
        description: "Tokens Figma",
        amountCents: m2,
        dueRule: "J+20",
        dueDate: null,
        acceptanceCriteria: ["Librairie Figma complète"],
      },
      {
        label: "Jalon 3 — Handoff & Documentation",
        description: "Documentation",
        amountCents: m3,
        dueRule: "J+30",
        dueDate: null,
        acceptanceCriteria: ["Guide d'intégration remis"],
      },
    ],
  });

  const sent = await harness.stage1.sendSequestreToClient({
    freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
    sequestreId: created.sequestreId,
  });

  await harness.stage1.acceptAgreementByClient({
    rawClientToken: sent.rawClientToken,
    versionNumber: 1,
    acceptedByName: "Marc Delacroix",
    acceptedByEmail: "marc.delacroix@atelier-lumiere.fr",
    explicitConsentChecked: true,
    locale: "fr",
  });

  const msList = await harness.db
    .select()
    .from(milestones)
    .where(eq(milestones.sequestreId, created.sequestreId));
  const sortedMs = [...msList].sort((a, b) => a.orderIndex - b.orderIndex);

  return {
    sequestreId: created.sequestreId,
    rawClientToken: sent.rawClientToken,
    milestones: sortedMs,
    m1Cents: m1,
    m2Cents: m2,
  };
}

async function createSteppedUpOpsActor(
  harness: Awaited<ReturnType<typeof createIsolatedStage2TestHarness>>,
  opsUserId: string = DEMO_PERSONAS.opsStaff.id
) {
  const { rawToken, tokenHash } = generateRandomToken("sess_ops");
  const sessionId = `sess_${crypto.randomUUID()}`;
  await harness.db.insert(sessions).values({
    id: sessionId,
    userId: opsUserId,
    tokenHash,
    expiresAt: new Date(Date.now() + 3600_000),
  });

  const credId = `cred_${opsUserId}_${crypto.randomUUID().slice(0, 8)}`;
  const pubKey = `spki_key_${opsUserId}`;
  await harness.stage2.enrollStaffWebAuthnCredential({
    userId: opsUserId,
    credentialId: credId,
    publicKeySpki: pubKey,
    label: "Hardware Security Key",
  });

  const proof = crypto
    .createHmac("sha256", pubKey)
    .update(`${credId}:${sessionId}`)
    .digest("hex");

  const actorCtx = await harness.stage2.verifyStaffStepUpChallenge({
    rawSessionToken: rawToken,
    method: "WEBAUTHN_ASSERTION",
    credentialId: credId,
    authenticatorAssertionProof: proof,
  });

  return { rawToken, sessionId, credId, pubKey, actorCtx };
}

describe("Stage 2 Suite 1: Startup Capability Matrix & Observability Redaction", () => {
  it("starts cleanly at R0 in simulated mode with all 8 preflight decisions BLOCKED_DECISION", () => {
    const { capabilities } = getValidatedRuntimeCapabilities({});
    expect(capabilities.releaseLevel).toBe("R0");
    expect(capabilities.paymentsMode).toBe("simulated");
    expect(capabilities.feeCollectionEnabled).toBe(false);
    expect(capabilities.esignatureEnabled).toBe(false);
    expect(capabilities.ordinaryInvoiceIssuanceEnabled).toBe(false);
    expect(capabilities.aiAllowRealDocuments).toBe(false);
    expect(capabilities.blockedDecisions).toHaveLength(8);
  });

  it("fails closed when sandbox/live payments, fees, e-signature, final invoices, or real-doc AI are enabled while gated decisions remain BLOCKED_DECISION", () => {
    // 1. Sandbox/live payments blocked without D-PSP-001
    expect(() =>
      getValidatedRuntimeCapabilities({
        PAYMENTS_MODE: "sandbox",
        PSP_PROVIDER: "custom_psp",
        KYC_PROVIDER: "custom_kyc",
      })
    ).toThrow(UnsafeRuntimeConfigurationError);

    expect(() =>
      getValidatedRuntimeCapabilities({
        PAYMENTS_MODE: "live",
        TANGO_DEMO_MODE: "false",
        STORAGE_DRIVER: "s3_compatible",
      })
    ).toThrow(UnsafeRuntimeConfigurationError);

    // 2. Live payments + demo mode or local storage forbidden even if D-PSP-001 were approved
    expect(() =>
      getValidatedRuntimeCapabilities(
        {
          PAYMENTS_MODE: "live",
          TANGO_DEMO_MODE: "true",
          STORAGE_DRIVER: "local",
        },
        { "D-PSP-001": "APPROVED_LIVE" }
      )
    ).toThrow(UnsafeRuntimeConfigurationError);

    // 3. Fee collection blocked without D-FEE-001 and CHART_V2
    expect(() =>
      getValidatedRuntimeCapabilities({
        FEE_COLLECTION_ENABLED: "true",
      })
    ).toThrow(UnsafeRuntimeConfigurationError);

    expect(() =>
      getValidatedRuntimeCapabilities(
        {
          FEE_COLLECTION_ENABLED: "true",
          LEDGER_CHART_VERSION: "CHART_V1_STAGE1_MIRROR",
        },
        { "D-FEE-001": "APPROVED_LIVE" }
      )
    ).toThrow(UnsafeRuntimeConfigurationError);

    // 4. E-signature blocked without D-LEGAL-001
    expect(() =>
      getValidatedRuntimeCapabilities({
        ESIGNATURE_ENABLED: "true",
      })
    ).toThrow(UnsafeRuntimeConfigurationError);

    // 5. Ordinary final invoice issuance blocked without D-INV-001
    expect(() =>
      getValidatedRuntimeCapabilities({
        ORDINARY_INVOICE_ISSUANCE_ENABLED: "true",
      })
    ).toThrow(UnsafeRuntimeConfigurationError);

    // 6. Real-document external AI blocked without D-AI-001 and non-mock EU model
    expect(() =>
      getValidatedRuntimeCapabilities({
        AI_ALLOW_REAL_DOCUMENTS: "true",
        AI_PROVIDER: "mock",
      })
    ).toThrow(UnsafeRuntimeConfigurationError);
  });

  it("redacts PANs, IBANs, tokens, secrets, and raw contract text in structured logs", () => {
    const scrubbedStr = redactSensitiveString(
      "IBAN FR7630006000011234567890189 Card 4532015112830366 Token ctok_abcdef1234567890"
    );
    expect(scrubbedStr).not.toContain("FR7630006000011234567890189");
    expect(scrubbedStr).not.toContain("4532015112830366");
    expect(scrubbedStr).not.toContain("ctok_abcdef1234567890");

    const obj = redactSensitiveFields({
      sequestreId: "seq_123",
      rawClientToken: "ctok_secret_999",
      contractText: "Confidential NDA & IP assignment clauses...",
      iban: "FR7630006000011234567890189",
    }) as Record<string, unknown>;
    expect(obj.sequestreId).toBe("seq_123");
    expect(obj.rawClientToken).toBe("[REDACTED]");
    expect(obj.contractText).toBe("[REDACTED]");
    expect(obj.iban).toBe("[REDACTED]");
  });
});

describe("Stage 2 Suite 2: Durable Payment Intents, Crash Safety, Idempotency & UNKNOWN_OUTCOME", () => {
  it("rolls back cleanly on pre-commit crash, commits durable intent+reservation+outbox BEFORE network calls, enforces idempotency conflicts, prevents double reservation, and requires provider lookup on UNKNOWN_OUTCOME", async () => {
    const harness = await createIsolatedStage2TestHarness();
    try {
      const fx = await createAcceptedSequestreFixture(harness, 10_000);

      // 1. Crash before commit leaves ZERO orphan rows and ZERO provider calls
      await expect(
        harness.stage2.createDurableFundingIntent({
          sequestreId: fx.sequestreId,
          actorId: "client-guest",
          actorRole: "CLIENT",
          payerEmail: "marc.delacroix@atelier-lumiere.fr",
          rail: "CARD_CB",
          amountCents: fx.m1Cents,
          idempotencyKey: "idem_crash_test_001",
          simulateCrashBeforeCommit: true,
        })
      ).rejects.toThrow(/SIMULATED_CRASH_BEFORE_DB_COMMIT/);

      expect(harness.paymentAdapter.dispatchCallCount).toBe(0);
      const orphanIntents = await harness.db
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.sequestreId, fx.sequestreId));
      expect(orphanIntents).toHaveLength(0);

      // 2. Atomic durable creation succeeds BEFORE any external network call
      const createdIntent = await harness.stage2.createDurableFundingIntent({
        sequestreId: fx.sequestreId,
        actorId: "client-guest",
        actorRole: "CLIENT",
        payerEmail: "marc.delacroix@atelier-lumiere.fr",
        rail: "CARD_CB",
        amountCents: fx.m1Cents, // €3,000.00
        idempotencyKey: "idem_fund_m1_001",
      });
      expect(createdIntent.replayedIdempotent).toBe(false);
      expect(harness.paymentAdapter.dispatchCallCount).toBe(0);

      const reservations = await harness.db
        .select()
        .from(fundingReservations)
        .where(eq(fundingReservations.intentId, createdIntent.intentId));
      expect(reservations).toHaveLength(1);
      expect(reservations[0]?.reservedCents).toBe(fx.m1Cents);

      const pendingObx = await harness.db
        .select()
        .from(outboxEvents)
        .where(eq(outboxEvents.sequestreId, fx.sequestreId));
      expect(
        pendingObx.some((e) => e.eventType === "payment_intent.dispatch")
      ).toBe(true);

      // 3. Exact idempotency replay returns identical intentId; altered payload throws IdempotencyConflictError
      const replayed = await harness.stage2.createDurableFundingIntent({
        sequestreId: fx.sequestreId,
        actorId: "client-guest",
        actorRole: "CLIENT",
        payerEmail: "marc.delacroix@atelier-lumiere.fr",
        rail: "CARD_CB",
        amountCents: fx.m1Cents,
        idempotencyKey: "idem_fund_m1_001",
      });
      expect(replayed.replayedIdempotent).toBe(true);
      expect(replayed.intentId).toBe(createdIntent.intentId);

      await expect(
        harness.stage2.createDurableFundingIntent({
          sequestreId: fx.sequestreId,
          actorId: "client-guest",
          actorRole: "CLIENT",
          payerEmail: "marc.delacroix@atelier-lumiere.fr",
          rail: "CARD_CB",
          amountCents: fx.m1Cents + 500, // Modified amount on same key!
          idempotencyKey: "idem_fund_m1_001",
        })
      ).rejects.toThrow(IdempotencyConflictError);

      // 4. Over-reservation guard: €3,000 is already reserved out of €10,000, so requesting €8,000 fails
      await expect(
        harness.stage2.createDurableFundingIntent({
          sequestreId: fx.sequestreId,
          actorId: "client-guest",
          actorRole: "CLIENT",
          payerEmail: "marc.delacroix@atelier-lumiere.fr",
          rail: "CARD_CB",
          amountCents: 800_000,
          idempotencyKey: "idem_over_reserve_002",
        })
      ).rejects.toThrow(/exceeds remaining unfunded project principal/);

      // 5. Provider network timeout after acceptance -> UNKNOWN_OUTCOME -> blind retry blocked -> lookup reconciles
      harness.paymentAdapter.setNextFaultMode("TIMEOUT_AFTER_ACCEPTANCE");
      const timedOutAttempt = await harness.stage2.dispatchPendingPaymentIntent({
        intentId: createdIntent.intentId,
        payerEmail: "marc.delacroix@atelier-lumiere.fr",
      });
      expect(timedOutAttempt.attemptStatus).toBe("UNKNOWN_OUTCOME");
      expect(timedOutAttempt.providerReference).toBeNull();

      await expect(
        harness.stage2.dispatchPendingPaymentIntent({
          intentId: createdIntent.intentId,
        })
      ).rejects.toThrow(UnknownOutcomeLookupRequiredError);

      const lookedUp = await harness.stage2.reconcileUnknownAttemptOutcome(
        timedOutAttempt.attemptId
      );
      expect(lookedUp.attemptStatus).toBe("REQUIRES_ACTION");
      expect(lookedUp.providerReference).toMatch(/^pnp_pay_/);
    } finally {
      harness.cleanup();
    }
  });
});

describe("Stage 2 Suite 3: UX-Only Return Nonce, Late Settlement After Cancel & Multi-Source Refunds", () => {
  it("keeps hosted return nonces UX-only, quarantines late settlement arriving AFTER cancellation under reconciliation hold, and splits multi-source refunds across original payments", async () => {
    const harness = await createIsolatedStage2TestHarness();
    try {
      const fx = await createAcceptedSequestreFixture(harness, 10_000);

      const intent1 = await harness.stage2.createDurableFundingIntent({
        sequestreId: fx.sequestreId,
        actorId: "client-guest",
        actorRole: "CLIENT",
        payerEmail: "marc.delacroix@atelier-lumiere.fr",
        rail: "CARD_CB",
        amountCents: fx.m1Cents, // €3,000
        idempotencyKey: "idem_cancel_race_001",
      });

      // 1. UX-only hosted return nonce never credits funds or ledger
      const returnView = await harness.stage2.consumeHostedReturnNonceUxOnly(
        intent1.returnNonce
      );
      expect(returnView.uxOnly).toBe(true);

      const msBeforeWebhook = await harness.db
        .select()
        .from(milestones)
        .where(eq(milestones.id, fx.milestones[0]!.id));
      expect(msBeforeWebhook[0]?.fundedCents).toBe(0);

      // 2. Dispatch, then cancel intent, then receive late `payment.succeeded` webhook!
      const dispatched1 = await harness.stage2.dispatchPendingPaymentIntent({
        intentId: intent1.intentId,
      });
      await harness.stage2.cancelOrVoidFundingIntent({
        intentId: intent1.intentId,
        reason: "Client abandoned checkout window",
      });

      const lateBody = JSON.stringify({
        eventId: "evt_late_settle_after_cancel_01",
        eventType: "payment.succeeded",
        environment: "simulated",
        providerReference: dispatched1.providerReference!,
        sequestreId: fx.sequestreId,
        amountCents: fx.m1Cents,
        currency: "EUR",
        rail: "CARD_CB",
        occurredAtIso: new Date().toISOString(),
      });
      const lateSig = signWebhookWithKeyId({
        rawBody: lateBody,
        secret: harness.runtime.config.PSP_WEBHOOK_SECRET,
      });

      const lateRes = await harness.stage2.ingestAndProcessCanonicalWebhook({
        rawBody: lateBody,
        signatureHeader: lateSig,
      });
      expect(lateRes.alreadyProcessed).toBe(false);
      expect(lateRes.quarantinedUnmatched).toBe(false);

      // Verify CRITICAL reconciliation exception + reconciliationHold = true + release blocked!
      const [seqAfterLate] = await harness.db
        .select()
        .from(sequestres)
        .where(eq(sequestres.id, fx.sequestreId));
      expect(seqAfterLate?.reconciliationHold).toBe(true);

      const lateExceptions = await harness.db
        .select()
        .from(reconciliationExceptions)
        .where(eq(reconciliationExceptions.sequestreId, fx.sequestreId));
      expect(
        lateExceptions.some(
          (e) =>
            e.exceptionCode === "LATE_SETTLEMENT_AFTER_CANCELLATION" &&
            e.severity === "CRITICAL"
        )
      ).toBe(true);

      await expect(
        harness.stage2.createDurableReleaseInstruction({
          sequestreId: fx.sequestreId,
          milestoneId: fx.milestones[0]!.id,
          amountCents: fx.m1Cents,
          idempotencyKey: "idem_blocked_rel_001",
        })
      ).rejects.toThrow(ReconciliationHoldBlockedError);

      // 3. Multi-source refund across TWO distinct settled source payments (€3,000 + €4,000)
      const fx2 = await createAcceptedSequestreFixture(harness, 10_000);
      const trancheA = await harness.stage2.createDurableFundingIntent({
        sequestreId: fx2.sequestreId,
        actorId: "client-guest",
        actorRole: "CLIENT",
        payerEmail: "marc@atelier.fr",
        rail: "CARD_CB",
        amountCents: 300_000, // €3,000
        idempotencyKey: "idem_msrc_a",
      });
      const dispA = await harness.stage2.dispatchPendingPaymentIntent({
        intentId: trancheA.intentId,
      });
      const bodyA = JSON.stringify({
        eventId: "evt_msrc_a_ok",
        eventType: "payment.succeeded",
        environment: "simulated",
        providerReference: dispA.providerReference!,
        sequestreId: fx2.sequestreId,
        amountCents: 300_000,
        currency: "EUR",
        rail: "CARD_CB",
        occurredAtIso: new Date().toISOString(),
      });
      await harness.stage2.ingestAndProcessCanonicalWebhook({
        rawBody: bodyA,
        signatureHeader: signWebhookWithKeyId({
          rawBody: bodyA,
          secret: harness.runtime.config.PSP_WEBHOOK_SECRET,
        }),
      });

      const trancheB = await harness.stage2.createDurableFundingIntent({
        sequestreId: fx2.sequestreId,
        actorId: "client-guest",
        actorRole: "CLIENT",
        payerEmail: "marc@atelier.fr",
        rail: "SEPA_CREDIT_TRANSFER",
        amountCents: 400_000, // €4,000
        idempotencyKey: "idem_msrc_b",
      });
      const dispB = await harness.stage2.dispatchPendingPaymentIntent({
        intentId: trancheB.intentId,
      });
      const bodyB = JSON.stringify({
        eventId: "evt_msrc_b_ok",
        eventType: "payment.succeeded",
        environment: "simulated",
        providerReference: dispB.providerReference!,
        sequestreId: fx2.sequestreId,
        amountCents: 400_000,
        currency: "EUR",
        rail: "SEPA_CREDIT_TRANSFER",
        occurredAtIso: new Date().toISOString(),
      });
      await harness.stage2.ingestAndProcessCanonicalWebhook({
        rawBody: bodyB,
        signatureHeader: signWebhookWithKeyId({
          rawBody: bodyB,
          secret: harness.runtime.config.PSP_WEBHOOK_SECRET,
        }),
      });

      // Refund €5,000 across source A (€3,000) + source B (€2,000)
      const refundResult = await harness.stage2.createMultiSourceRefundInstructions({
        sequestreId: fx2.sequestreId,
        milestoneId: fx2.milestones[0]!.id,
        totalRefundCents: 500_000, // €5,000 -> must split into €3,000 + €2,000!
        idempotencyKeyPrefix: "idem_multisrc_ref_5k",
      });

      expect(refundResult.dispatchedLegs).toHaveLength(2);
      expect(refundResult.dispatchedLegs[0]?.amountCents).toBe(300_000);
      expect(refundResult.dispatchedLegs[1]?.amountCents).toBe(200_000);
      expect(refundResult.dispatchedLegs[0]?.sourcePaymentId).not.toBe(
        refundResult.dispatchedLegs[1]?.sourcePaymentId
      );
    } finally {
      harness.cleanup();
    }
  });
});

describe("Stage 2 Suite 4: Canonical Webhook Pipeline (Non-Poisoning, Key Rotation, Quarantine & Atomic Rollback)", () => {
  it("prevents forged signatures from poisoning valid eventIds, supports key rotation, quarantines unmatched webhooks, ignores stale regressions, and rolls back incomplete journals atomically", async () => {
    const harness = await createIsolatedStage2TestHarness();
    try {
      const fx = await createAcceptedSequestreFixture(harness, 10_000);
      const intent = await harness.stage2.createDurableFundingIntent({
        sequestreId: fx.sequestreId,
        actorId: "client-guest",
        actorRole: "CLIENT",
        payerEmail: "marc@atelier.fr",
        rail: "CARD_CB",
        amountCents: fx.m1Cents,
        idempotencyKey: "idem_wh_pipeline_01",
      });
      const disp = await harness.stage2.dispatchPendingPaymentIntent({
        intentId: intent.intentId,
      });

      const validPayload = JSON.stringify({
        eventId: "evt_non_poison_target_001",
        eventType: "payment.succeeded",
        environment: "simulated",
        providerReference: disp.providerReference!,
        sequestreId: fx.sequestreId,
        amountCents: fx.m1Cents,
        currency: "EUR",
        rail: "CARD_CB",
        occurredAtIso: new Date().toISOString(),
      });

      // 1. Attacker sends forged signature with valid `eventId` -> recorded in `webhook_rejections`, NOT `webhook_inbox`
      await expect(
        harness.stage2.ingestAndProcessCanonicalWebhook({
          rawBody: validPayload,
          signatureHeader: "t=1700000000,v1=deadbeef0000forgedsignature",
          enforceTimestampWindow: false,
        })
      ).rejects.toThrow(AuthorizationError);

      const rejections = await harness.db.select().from(webhookRejections);
      expect(
        rejections.some((r) => r.claimedEventId === "evt_non_poison_target_001")
      ).toBe(true);

      const inboxAfterForgery = await harness.db
        .select()
        .from(webhookInbox)
        .where(eq(webhookInbox.eventId, "evt_non_poison_target_001"));
      expect(inboxAfterForgery).toHaveLength(0);

      // 2. Expired timestamp outside replay window is rejected
      const expiredSig = signWebhookWithKeyId({
        rawBody: validPayload,
        secret: harness.runtime.config.PSP_WEBHOOK_SECRET,
        timestampSec: 1_700_000_000,
      });
      await expect(
        harness.stage2.ingestAndProcessCanonicalWebhook({
          rawBody: validPayload,
          signatureHeader: expiredSig,
          enforceTimestampWindow: true,
          nowSec: 1_700_001_000, // 1000s > 300s tolerance
        })
      ).rejects.toThrow(AuthorizationError);

      // 3. Atomic rollback on injected incomplete journal fault -> neither payment nor inbox nor ledger persists!
      const validPreviousKeySig = signWebhookWithKeyId({
        rawBody: validPayload,
        secret: harness.runtime.config.PSP_WEBHOOK_PREVIOUS_SECRET, // Key rotation test!
        keyId: "prev-key-0000",
      });

      await expect(
        harness.stage2.ingestAndProcessCanonicalWebhook({
          rawBody: validPayload,
          signatureHeader: validPreviousKeySig,
          injectIncompleteJournalFault: true,
        })
      ).rejects.toThrow(/requires at least two lines/);

      const [msAfterFault] = await harness.db
        .select()
        .from(milestones)
        .where(eq(milestones.id, fx.milestones[0]!.id));
      expect(msAfterFault?.fundedCents).toBe(0);

      // 4. Genuine webhook signed with previous rotating secret now commits atomically!
      const okRes = await harness.stage2.ingestAndProcessCanonicalWebhook({
        rawBody: validPayload,
        signatureHeader: validPreviousKeySig,
      });
      expect(okRes.alreadyProcessed).toBe(false);
      expect(okRes.quarantinedUnmatched).toBe(false);

      const [msAfterSuccess] = await harness.db
        .select()
        .from(milestones)
        .where(eq(milestones.id, fx.milestones[0]!.id));
      expect(msAfterSuccess?.fundedCents).toBe(fx.m1Cents);

      // 5. Out-of-order stale `payment.pending` arriving AFTER `payment.succeeded` is ignored safely
      const stalePayload = JSON.stringify({
        eventId: "evt_stale_pending_002",
        eventType: "payment.pending",
        environment: "simulated",
        providerReference: disp.providerReference!,
        sequestreId: fx.sequestreId,
        amountCents: fx.m1Cents,
        currency: "EUR",
        occurredAtIso: new Date().toISOString(),
      });
      const staleRes = await harness.stage2.ingestAndProcessCanonicalWebhook({
        rawBody: stalePayload,
        signatureHeader: signWebhookWithKeyId({
          rawBody: stalePayload,
          secret: harness.runtime.config.PSP_WEBHOOK_SECRET,
        }),
      });
      expect(staleRes.staleIgnored).toBe(true);

      // 6. Unmatched webhook quarantined, then replayed once payment row appears
      const orphanRef = "pnp_pay_late_local_row_99";
      const orphanPayload = JSON.stringify({
        eventId: "evt_unmatched_early_99",
        eventType: "payment.succeeded",
        environment: "simulated",
        providerReference: orphanRef,
        sequestreId: fx.sequestreId,
        amountCents: fx.m2Cents,
        currency: "EUR",
        occurredAtIso: new Date().toISOString(),
      });
      const qRes = await harness.stage2.ingestAndProcessCanonicalWebhook({
        rawBody: orphanPayload,
        signatureHeader: signWebhookWithKeyId({
          rawBody: orphanPayload,
          secret: harness.runtime.config.PSP_WEBHOOK_SECRET,
        }),
      });
      expect(qRes.quarantinedUnmatched).toBe(true);

      // Insert the delayed local payment row and replay quarantined unmatched webhooks
      await harness.db.insert(payments).values({
        id: `pay_late_${crypto.randomUUID()}`,
        sequestreId: fx.sequestreId,
        milestoneId: null,
        fundingType: "MILESTONE_TOP_UP",
        method: "CARD",
        scenario: "PROVIDER_NEUTRAL",
        amountCents: fx.m2Cents,
        currency: "EUR",
        status: "PENDING",
        providerReference: orphanRef,
      });

      const replayRes = await harness.stage2.replayQuarantinedUnmatchedWebhooks();
      expect(replayRes.resolvedCount).toBe(1);

      const [ms2AfterReplay] = await harness.db
        .select()
        .from(milestones)
        .where(eq(milestones.id, fx.milestones[1]!.id));
      expect(ms2AfterReplay?.fundedCents).toBe(fx.m2Cents);
    } finally {
      harness.cleanup();
    }
  });
});

describe("Stage 2 Suite 5: PostgreSQL Immutability Triggers, CHART_V2 Fee Vectors & Reconciliation", () => {
  it("enforces DB immutability triggers on ledger_transactions, ledger_entries, and fee_quotes, validates exact CHART_V2 cent vectors, and resolves reconciliation variances via Maker/Checker compensating journals", async () => {
    const harness = await createIsolatedStage2TestHarness();
    try {
      // 1. Verify expected-cent CHART_V2 fee & VAT vectors under RC-FLAT-490-HT-V1
      // Vector C: €3,600 M1 SPLIT_50_50 = €176.40 HT + €35.28 VAT (20%) = €211.68 TTC (€105.84 each)
      const quoteSplit = buildImmutableFeeQuoteSnapshot({
        principalBaseCents: 360_000,
        estimatedFeeHtCents: 17_640,
        relationshipTier: "NEW",
        tierEvidenceSummary: "flat_490bps_ht_min_900c_per_milestone",
        feeBearer: "SPLIT_50_50",
        vatRateBps: 2_000,
        feeCollectionEnabled: true,
      });
      expect(quoteSplit.rateCardVersion).toBe("RC-FLAT-490-HT-V1");
      expect(quoteSplit.feeHtCents).toBe(17_640);
      expect(quoteSplit.vatCents).toBe(3_528);
      expect(quoteSplit.feeTtcCents).toBe(21_168);
      expect(quoteSplit.clientFeeShareTtcCents).toBe(10_584);
      expect(quoteSplit.freelancerFeeShareTtcCents).toBe(10_584);
      expect(quoteSplit.grossClientChargeCents).toBe(370_584);
      expect(quoteSplit.netFreelancerSettlementCents).toBe(349_416);

      // Funding MUST defer client fee (zero revenue or VAT recognized at funding!)
      const splitFundLines = buildProductionFundingJournalLines({
        securedPrincipalCents: 360_000,
        clientFeeTtcCents: quoteSplit.clientFeeShareTtcCents,
        observedPspFeeCents: 4_100,
        feeCollectionApproved: true,
      });
      expect(
        splitFundLines.some(
          (l) =>
            l.accountCode === "TANGO_FEE_REVENUE_HT" ||
            l.accountCode === "FR_VAT_COLLECTED_PAYABLE"
        )
      ).toBe(false);
      expect(
        splitFundLines.find((l) => l.accountCode === "DEFERRED_CLIENT_FEE_LIABILITY")
      ).toEqual({
        accountCode: "DEFERRED_CLIENT_FEE_LIABILITY",
        direction: "CREDIT",
        amountCents: 10_584,
      });
      expect(() =>
        validateProductionBalancedJournalLines(splitFundLines, {
          feeCollectionApproved: false,
        })
      ).toThrow();

      // Release recognizes BOTH deferred client fee & deducted freelancer fee into revenue + VAT
      const splitReleaseLines = buildProductionReleaseJournalLines({
        releasedPrincipalCents: 360_000,
        clientFeeHtCents: quoteSplit.clientFeeShareHtCents,
        clientVatCents: quoteSplit.clientVatShareCents,
        freelancerFeeHtCents: quoteSplit.freelancerFeeShareHtCents,
        freelancerVatCents: quoteSplit.freelancerVatShareCents,
        feeCollectionApproved: true,
      });
      expect(
        splitReleaseLines.find((l) => l.accountCode === "TANGO_FEE_REVENUE_HT")?.amountCents
      ).toBe(17_640);
      expect(
        splitReleaseLines.find((l) => l.accountCode === "FR_VAT_COLLECTED_PAYABLE")
          ?.amountCents
      ).toBe(3_528);
      // Verify hold & liabilities zero out cleanly after fund + release
      const netAcct = (
        all: typeof splitFundLines,
        code: string,
        normal: "DEBIT" | "CREDIT"
      ) =>
        all
          .filter((l) => l.accountCode === code)
          .reduce(
            (acc, l) =>
              acc + (l.direction === normal ? l.amountCents : -l.amountCents),
            0
          );
      const fundPlusRelease = [...splitFundLines, ...splitReleaseLines];
      expect(netAcct(fundPlusRelease, "PSP_SAFEGUARDED_PRINCIPAL_HOLD", "DEBIT")).toBe(0);
      expect(netAcct(fundPlusRelease, "SEQUESTRE_PRINCIPAL_LIABILITY", "CREDIT")).toBe(0);
      expect(netAcct(fundPlusRelease, "DEFERRED_CLIENT_FEE_LIABILITY", "CREDIT")).toBe(0);
      expect(netAcct(fundPlusRelease, "TANGO_FEE_RECEIVABLE", "DEBIT")).toBe(21_168);

      // Refund of SPLIT_50_50 milestone minus €41.00 non-refundable PSP fee -> €0 revenue, €0 VAT, €0 net expense
      const splitRefundLines = buildProductionRefundJournalLines({
        refundedPrincipalCents: 360_000,
        refundedClientFeeTtcCents: 10_584,
        nonRefundablePspFeeCents: 4_100,
        feeCollectionApproved: true,
      });
      expect(
        splitRefundLines.some(
          (l) =>
            l.accountCode === "TANGO_FEE_REVENUE_HT" ||
            l.accountCode === "FR_VAT_COLLECTED_PAYABLE"
        )
      ).toBe(false);
      const fundPlusRefund = [...splitFundLines, ...splitRefundLines];
      expect(netAcct(fundPlusRefund, "PSP_SAFEGUARDED_PRINCIPAL_HOLD", "DEBIT")).toBe(0);
      expect(netAcct(fundPlusRefund, "SEQUESTRE_PRINCIPAL_LIABILITY", "CREDIT")).toBe(0);
      expect(netAcct(fundPlusRefund, "DEFERRED_CLIENT_FEE_LIABILITY", "CREDIT")).toBe(0);
      expect(netAcct(fundPlusRefund, "PSP_PROCESSING_FEE_EXPENSE", "DEBIT")).toBe(0);
      expect(netAcct(fundPlusRefund, "PSP_SETTLEMENT_CLEARING", "CREDIT")).toBe(0);

      // Vector D: Freelancer-borne on €10,000 flat 4.9% = €490 HT + €98 VAT = €588 TTC -> €9,412 net payout
      const quoteFreelancer = buildImmutableFeeQuoteSnapshot({
        principalBaseCents: 1_000_000,
        estimatedFeeHtCents: 49_000,
        relationshipTier: "TRUSTED",
        tierEvidenceSummary: "flat_490bps_ht_min_900c_per_milestone",
        feeBearer: "FREELANCER",
        vatRateBps: 2_000,
        feeCollectionEnabled: true,
      });
      expect(quoteFreelancer.feeHtCents).toBe(49_000);
      expect(quoteFreelancer.vatCents).toBe(9_800);
      expect(quoteFreelancer.netFreelancerSettlementCents).toBe(941_200);

      const flReleaseLines = buildProductionReleaseJournalLines({
        releasedPrincipalCents: 1_000_000,
        freelancerFeeHtCents: quoteFreelancer.feeHtCents,
        freelancerVatCents: quoteFreelancer.vatCents,
        feeCollectionApproved: true,
      });
      expect(() =>
        validateProductionBalancedJournalLines(flReleaseLines, {
          feeCollectionApproved: true,
        })
      ).not.toThrow();

      // Odd-cent TTC rounding (feeHt = 30,001, vatRateBps = 0 -> 15,000 freelancer + 15,001 client)
      const quoteOddSplit = buildImmutableFeeQuoteSnapshot({
        principalBaseCents: 612_265,
        estimatedFeeHtCents: 30_001,
        relationshipTier: "PROVEN",
        tierEvidenceSummary: "Odd-cent rounding vector",
        feeBearer: "SPLIT_50_50",
        vatRateBps: 0,
        feeCollectionEnabled: true,
      });
      expect(quoteOddSplit.feeTtcCents).toBe(30_001);
      expect(quoteOddSplit.freelancerFeeShareTtcCents).toBe(15_000);
      expect(quoteOddSplit.clientFeeShareTtcCents).toBe(15_001);

      // 2. PostgreSQL immutability triggers block UPDATE on ledger_transactions, ledger_entries, fee_quotes and DELETE on live records
      const fx = await createAcceptedSequestreFixture(harness, 10_000);
      const intent = await harness.stage2.createDurableFundingIntent({
        sequestreId: fx.sequestreId,
        actorId: "client-guest",
        actorRole: "CLIENT",
        payerEmail: "marc@atelier.fr",
        rail: "CARD_CB",
        amountCents: fx.m1Cents,
        idempotencyKey: "idem_immut_01",
      });
      const disp = await harness.stage2.dispatchPendingPaymentIntent({
        intentId: intent.intentId,
      });
      const body = JSON.stringify({
        eventId: "evt_immut_01",
        eventType: "payment.succeeded",
        environment: "simulated",
        providerReference: disp.providerReference!,
        sequestreId: fx.sequestreId,
        amountCents: fx.m1Cents,
        currency: "EUR",
        occurredAtIso: new Date().toISOString(),
      });
      await harness.stage2.ingestAndProcessCanonicalWebhook({
        rawBody: body,
        signatureHeader: signWebhookWithKeyId({
          rawBody: body,
          secret: harness.runtime.config.PSP_WEBHOOK_SECRET,
        }),
      });

      const [ltx] = await harness.db
        .select()
        .from(ledgerTransactions)
        .where(eq(ledgerTransactions.sequestreId, fx.sequestreId));
      expect(ltx).toBeDefined();

      await expect(
        harness.db.execute(
          sql`UPDATE ledger_transactions SET description = 'tampered' WHERE id = ${ltx!.id}`
        )
      ).rejects.toThrow(/Immutable financial record in ledger_transactions cannot be updated/i);

      const [le] = await harness.db
        .select()
        .from(ledgerEntries)
        .where(eq(ledgerEntries.transactionId, ltx!.id));
      await expect(
        harness.db.execute(
          sql`UPDATE ledger_entries SET amount_cents = 1 WHERE id = ${le!.id}`
        )
      ).rejects.toThrow(/Immutable financial record in ledger_entries cannot be updated/i);

      const [fq] = await harness.db
        .select()
        .from(feeQuotes)
        .where(eq(feeQuotes.sequestreId, fx.sequestreId));
      await expect(
        harness.db.execute(
          sql`UPDATE fee_quotes SET fee_ht_cents = 999 WHERE id = ${fq!.id}`
        )
      ).rejects.toThrow(/Immutable financial record in fee_quotes cannot be updated/i);

      // Insert a live ledger record (`is_live_record = TRUE`) and verify DELETE is rejected by trigger
      const liveTxId = `ltx_live_${crypto.randomUUID()}`;
      await harness.db.insert(ledgerTransactions).values({
        id: liveTxId,
        sequestreId: fx.sequestreId,
        milestoneId: null,
        transactionType: "FUNDING_CONFIRMED",
        originType: "live_test",
        originId: "orig_live_1",
        description: "Live record delete protection check",
        currency: "EUR",
        isLiveRecord: true,
        metadataJson: {},
      });
      await expect(
        harness.db.execute(
          sql`DELETE FROM ledger_transactions WHERE id = ${liveTxId}`
        )
      ).rejects.toThrow(/Live ledger_transactions record .* cannot be deleted/i);

      // 3. Settlement reconciliation variance -> hold -> Maker/Checker compensating journal resolution
      const maker = await createSteppedUpOpsActor(
        harness,
        DEMO_PERSONAS.opsStaff.id
      );
      const checker = await createSteppedUpOpsActor(
        harness,
        DEMO_PERSONAS.opsChecker.id
      );

      // Settlement report claims €2,950 instead of €3,000 for `disp.providerReference` -> €50 variance!
      const reconRun = await harness.stage2.importSettlementReportAndReconcile({
        actorCtx: maker.actorCtx,
        sourceProvider: "psp-settlement-csv",
        periodStartIso: "2026-11-01",
        periodEndIso: "2026-11-12",
        scopedSequestreIds: [fx.sequestreId],
        reportLines: [
          {
            lineId: "sline_1",
            providerReference: disp.providerReference!,
            sequestreId: fx.sequestreId,
            movementType: "FUNDING",
            grossAmountCents: fx.m1Cents - 5_000,
            pspFeeCents: 0,
            netAmountCents: fx.m1Cents - 5_000,
            currency: "EUR",
            valueDateIso: "2026-11-12",
          },
        ],
      });
      expect(reconRun.exceptionCount).toBeGreaterThanOrEqual(1);
      expect(reconRun.blockedSequestreIds).toContain(fx.sequestreId);

      // Release is blocked while reconciliationHold is active, whereas supervised refund stays operable!
      await expect(
        harness.stage2.createDurableReleaseInstruction({
          sequestreId: fx.sequestreId,
          milestoneId: fx.milestones[0]!.id,
          amountCents: 10_000,
          idempotencyKey: "idem_rel_under_hold",
        })
      ).rejects.toThrow(ReconciliationHoldBlockedError);

      const openEx = await harness.db
        .select()
        .from(reconciliationExceptions)
        .where(eq(reconciliationExceptions.runId, reconRun.runId));

      // Maker creates request; Maker trying to self-approve fails DualControlMakerCheckerError!
      const mcReq = await harness.stage2.createMakerCheckerRequest({
        actorCtx: maker.actorCtx,
        requiredMakerAction: "POST_COMPENSATING_JOURNAL",
        actionType: "RECONCILIATION_COMPENSATING_JOURNAL",
        targetEntityType: "reconciliation_exceptions",
        targetEntityId: openEx[0]!.id,
        amountCents: 5_000,
        payload: { exceptionIds: openEx.map((e) => e.id) },
        makerReason: "Compensating adjustment for settlement fee deduction variance",
      });

      await expect(
        harness.stage2.decideMakerCheckerRequest({
          checkerCtx: maker.actorCtx, // Same actor!
          approvalId: mcReq.approvalId,
          decision: "APPROVED",
          checkerReason: "Self-approval attempt",
        })
      ).rejects.toThrow(DualControlMakerCheckerError);

      // Distinct Checker (`user-demo-ops-checker`) approves!
      const mcApproved = await harness.stage2.decideMakerCheckerRequest({
        checkerCtx: checker.actorCtx,
        approvalId: mcReq.approvalId,
        decision: "APPROVED",
        checkerReason: "Verified against PSP daily settlement statement",
      });
      expect(mcApproved.status).toBe("APPROVED");

      for (const ex of openEx) {
        await harness.stage2.resolveReconciliationExceptionWithCompensatingJournal({
          actorCtx: maker.actorCtx,
          exceptionId: ex.id,
          makerCheckerApprovalId: mcReq.approvalId,
          reason: "Approved compensating journal entry",
        });
      }

      const [seqCleared] = await harness.db
        .select()
        .from(sequestres)
        .where(eq(sequestres.id, fx.sequestreId));
      expect(seqCleared?.reconciliationHold).toBe(false);

      const auditHealth = await harness.stage2.runGlobalLedgerInvariantAudit();
      expect(auditHealth.healthy).toBe(true);

      // 4. Verify RC-FLAT-490-HT-V1 fee quote stores per-milestone tranche breakdown
      const [fqRow] = await harness.db
        .select()
        .from(feeQuotes)
        .where(eq(feeQuotes.id, intent.feeQuoteId));
      expect(fqRow?.rateCardVersion).toBe("RC-FLAT-490-HT-V1");
      expect(fqRow?.trancheBreakdownJson).toHaveLength(1);
      expect(fqRow?.trancheBreakdownJson?.[0]?.milestoneId).toBe(fx.milestones[0]!.id);
      expect(fqRow?.trancheBreakdownJson?.[0]?.feeHtCents).toBe(
        Math.max(900, Math.round((fx.m1Cents * 490) / 10_000))
      );

      // 5. Verify multi-source refund deducts nonRefundablePspFeeCents and retires full milestone balance
      const pspCommissionCents = 4_100;
      const refundRes = await harness.stage2.createMultiSourceRefundInstructions({
        sequestreId: fx.sequestreId,
        milestoneId: fx.milestones[0]!.id,
        totalRefundCents: fx.m1Cents,
        nonRefundablePspFeeCents: pspCommissionCents,
        idempotencyKeyPrefix: "idem_ref_psp_deduct_01",
      });
      expect(refundRes.nonRefundablePspFeeCents).toBe(pspCommissionCents);
      expect(refundRes.netClientRefundCents).toBe(fx.m1Cents - pspCommissionCents);
      expect(refundRes.dispatchedLegs).toHaveLength(1);
      expect(refundRes.dispatchedLegs[0]?.amountCents).toBe(
        fx.m1Cents - pspCommissionCents
      );
      expect(refundRes.dispatchedLegs[0]?.nonRefundablePspFeeCents).toBe(
        pspCommissionCents
      );

      const refBody = JSON.stringify({
        eventId: "evt_ref_psp_deduct_01",
        eventType: "refund.succeeded",
        environment: "simulated",
        providerReference: refundRes.dispatchedLegs[0]!.providerReference,
        sequestreId: fx.sequestreId,
        milestoneId: fx.milestones[0]!.id,
        amountCents: fx.m1Cents - pspCommissionCents,
        currency: "EUR",
        occurredAtIso: new Date().toISOString(),
      });
      await harness.stage2.ingestAndProcessCanonicalWebhook({
        rawBody: refBody,
        signatureHeader: signWebhookWithKeyId({
          rawBody: refBody,
          secret: harness.runtime.config.PSP_WEBHOOK_SECRET,
        }),
      });

      const [ms1Refunded] = await harness.db
        .select()
        .from(milestones)
        .where(eq(milestones.id, fx.milestones[0]!.id));
      expect(ms1Refunded?.status).toBe("REFUNDED");
      expect(ms1Refunded?.refundedCents).toBe(fx.m1Cents);
    } finally {
      harness.cleanup();
    }
  });
});

describe("Stage 2 Suite 6: Staff MFA, RBAC, Quarantine, Tamper Detection, DSR Legal Hold & Worker Fencing", () => {
  it("enforces step-up freshness, recovery-code session revocation, RBAC read-only boundaries, malware quarantine, SHA-256 tamper detection, legal-hold DSR retention, worker fencing tokens, distributed rate limits, and D-INV-001 invoice gating", async () => {
    const harness = await createIsolatedStage2TestHarness();
    try {
      // 1. Un-stepped-up OPS session (`SESSION_ONLY`) is rejected on Emergency Stop
      const { rawToken: session1Raw, tokenHash: session1Hash } =
        generateRandomToken("sess_plain");
      await harness.db.insert(sessions).values({
        id: `sess_plain_${crypto.randomUUID()}`,
        userId: DEMO_PERSONAS.opsStaff.id,
        tokenHash: session1Hash,
        expiresAt: new Date(Date.now() + 3600_000),
      });
      const plainCtx = await harness.stage2.resolveActorAuthContext({
        rawSessionToken: session1Raw,
      });
      expect(plainCtx.authStrength).toBe("SESSION_ONLY");

      await expect(
        harness.stage2.setEmergencyStop({
          actorCtx: plainCtx,
          active: true,
          reason: "Attempt without MFA step-up",
        })
      ).rejects.toThrow(StepUpAuthenticationRequiredError);

      // Step-up freshness expiry (> 10 minutes old) is also rejected
      expect(() =>
        assertStaffActionAuthorized(
          {
            ...plainCtx,
            authStrength: "WEBAUTHN_MFA",
            mfaVerifiedAtMs: Date.now() - 11 * 60 * 1000,
          },
          "TOGGLE_EMERGENCY_STOP"
        )
      ).toThrow(StepUpAuthenticationRequiredError);

      // 2. Recovery code step-up upgrades current session AND revokes other active sessions
      const { rawToken: session2Raw, tokenHash: session2Hash } =
        generateRandomToken("sess_rec");
      await harness.db.insert(sessions).values({
        id: `sess_rec_${crypto.randomUUID()}`,
        userId: DEMO_PERSONAS.opsStaff.id,
        tokenHash: session2Hash,
        expiresAt: new Date(Date.now() + 3600_000),
      });
      const recoveryCodes = await harness.stage2.generateStaffRecoveryCodes(
        DEMO_PERSONAS.opsStaff.id
      );
      const recCtx = await harness.stage2.verifyStaffStepUpChallenge({
        rawSessionToken: session2Raw,
        method: "RECOVERY_CODE",
        rawRecoveryCode: recoveryCodes[0],
      });
      expect(recCtx.authStrength).toBe("RECOVERY_CODE_MFA");

      // Previous `session1Raw` must now be revoked!
      await expect(
        harness.stage2.resolveActorAuthContext({ rawSessionToken: session1Raw })
      ).rejects.toThrow(AuthorizationError);

      // Emergency stop activates & blocks funding intent creation, then clears cleanly
      await harness.stage2.setEmergencyStop({
        actorCtx: recCtx,
        active: true,
        reason: "Scheduled security drill",
      });
      const fx = await createAcceptedSequestreFixture(harness, 5_000);
      await expect(
        harness.stage2.createDurableFundingIntent({
          sequestreId: fx.sequestreId,
          actorId: "client-guest",
          actorRole: "CLIENT",
          payerEmail: "marc@atelier.fr",
          rail: "CARD_CB",
          amountCents: fx.m1Cents,
          idempotencyKey: "idem_blocked_estop",
        })
      ).rejects.toThrow(EmergencyStopBlockedError);

      await harness.stage2.setEmergencyStop({
        actorCtx: recCtx,
        active: false,
        reason: "Drill concluded",
      });

      // 3. Quarantine: EICAR & SVG <script> rejected; clean PDF passes; disk tampering detected!
      const eicarUpload = await harness.stage2.uploadQuarantinedEvidence({
        sequestreId: fx.sequestreId,
        uploadedByActorId: DEMO_PERSONAS.freelancerPrimary.id,
        namespace: "deliverables",
        originalFilename: "infected-proof.txt",
        mimeType: "text/plain",
        chunks: [
          Buffer.from(
            "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*"
          ),
        ],
      });

      // Blocked while still in UPLOADED (unscanned) state!
      await expect(
        harness.stage2.assertCleanEvidenceForAttachment(eicarUpload.storageKey)
      ).rejects.toThrow(StorageQuarantineBlockedError);

      const eicarScan = await harness.stage2.scanPersistedEvidenceObject(
        eicarUpload.storageKey
      );
      expect(eicarScan.status).toBe("REJECTED");

      await expect(
        harness.stage2.assertCleanEvidenceForAttachment(eicarUpload.storageKey)
      ).rejects.toThrow(StorageQuarantineBlockedError);

      // Clean PDF upload + scan + signed download grant + post-scan tamper check
      const cleanUpload = await harness.stage2.uploadQuarantinedEvidence({
        sequestreId: fx.sequestreId,
        uploadedByActorId: DEMO_PERSONAS.freelancerPrimary.id,
        namespace: "deliverables",
        originalFilename: "audit-ux-v1.pdf",
        mimeType: "application/pdf",
        chunks: [Buffer.from("%PDF-1.7\nClean deliverable specification\n%%EOF")],
      });
      const cleanScan = await harness.stage2.scanPersistedEvidenceObject(
        cleanUpload.storageKey
      );
      expect(cleanScan.status).toBe("CLEAN");

      const grant = await harness.stage2.issueSignedEvidenceDownload({
        storageKey: cleanUpload.storageKey,
        actorId: DEMO_PERSONAS.freelancerPrimary.id,
      });
      expect(grant.authorizedUrlPath).toContain("sig=");

      // Tamper bytes on disk and verify SHA-256 check catches it!
      const diskPath = path.join(harness.tempStorageDir, cleanUpload.storageKey);
      fs.writeFileSync(diskPath, Buffer.from("%PDF-1.7\nCORRUPTED BYTES\n%%EOF"));
      await expect(
        harness.stage2.assertCleanEvidenceForAttachment(cleanUpload.storageKey)
      ).rejects.toThrow(StorageIntegrityTamperError);

      // Fault-isolated document parser never crashes on random binary bytes
      const extracted = safeExtractDocumentText({
        bytes: Buffer.from([0x00, 0xff, 0xfe, 0x89, 0x50, 0x4e, 0x47]),
        mimeType: "application/pdf",
      });
      expect(extracted.ok).toBeDefined();

      // 4. Legal-Hold DSR Deletion retains held evidence & KYC records while purging non-held files
      const heldUpload = await harness.stage2.uploadQuarantinedEvidence({
        sequestreId: fx.sequestreId,
        uploadedByActorId: DEMO_PERSONAS.freelancerPrimary.id,
        namespace: "disputes",
        originalFilename: "held-dispute-contract.pdf",
        mimeType: "application/pdf",
        chunks: [Buffer.from("%PDF-1.7\nHeld dispute evidence\n%%EOF")],
        legalHold: true,
        legalHoldReason: "Active contractual dispute retention",
      });

      expect(() =>
        harness.runtime.storageProvider.deleteFile(heldUpload.storageKey, {
          legalHold: true,
        })
      ).toThrow(LegalHoldDeletionBlockedError);

      const dsrRes = await harness.stage2.executeDsrDeletionWorkflow({
        subjectUserId: DEMO_PERSONAS.freelancerPrimary.id,
        subjectEmail: DEMO_PERSONAS.freelancerPrimary.email,
      });
      expect(dsrRes.status).toBe("PARTIAL_LEGAL_HOLD");
      expect(dsrRes.retainedLegalHoldKeys).toContain(heldUpload.storageKey);
      expect(dsrRes.purgedKeys).toContain(cleanUpload.storageKey);

      // 5. Worker lease acquisition + takeover increments fencingToken and fences stale worker!
      const lease1 = await harness.stage2.acquireOrRenewWorkerLease({
        leaseKey: "outbox_main",
        workerId: "worker_node_A",
        ttlMs: 1_000,
        nowMs: 1_000_000,
      });
      expect(lease1.acquired).toBe(true);
      expect(lease1.fencingToken).toBe(1);

      const lease2 = await harness.stage2.acquireOrRenewWorkerLease({
        leaseKey: "outbox_main",
        workerId: "worker_node_B",
        ttlMs: 5_000,
        nowMs: 1_002_000, // After worker_node_A's lease expired!
      });
      expect(lease2.acquired).toBe(true);
      expect(lease2.fencingToken).toBe(2);

      await expect(
        harness.stage2.assertActiveFencingToken({
          leaseKey: "outbox_main",
          workerId: "worker_node_A",
          fencingToken: lease1.fencingToken,
        })
      ).rejects.toThrow(StaleWorkerFenceError);

      // 6. Distributed Postgres rate limiter & D-INV-001 ordinary invoice gate
      const rl1 = await harness.runtime.rateLimiter.consume({
        bucketKey: "test:auth:ip1",
        maxRequests: 2,
        windowMs: 60_000,
        nowMs: 5_000_000,
      });
      const rl2 = await harness.runtime.rateLimiter.consume({
        bucketKey: "test:auth:ip1",
        maxRequests: 2,
        windowMs: 60_000,
        nowMs: 5_000_100,
      });
      const rl3 = await harness.runtime.rateLimiter.consume({
        bucketKey: "test:auth:ip1",
        maxRequests: 2,
        windowMs: 60_000,
        nowMs: 5_000_200,
      });
      expect(rl1.allowed).toBe(true);
      expect(rl2.allowed).toBe(true);
      expect(rl3.allowed).toBe(false);

      await expect(
        harness.stage2.issueOrdinaryInvoiceOrCreditNote({
          sequestreId: fx.sequestreId,
          freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
          documentKind: "INVOICE",
          amountHtCents: 300_000,
          vatCents: 60_000,
          requestFinalNonDraft: true,
        })
      ).rejects.toThrow(DecisionBlockedProviderError);

      const draftInv = await harness.stage2.issueOrdinaryInvoiceOrCreditNote({
        sequestreId: fx.sequestreId,
        freelancerId: DEMO_PERSONAS.freelancerPrimary.id,
        documentKind: "INVOICE",
        amountHtCents: 300_000,
        vatCents: 60_000,
      });
      expect(draftInv.isDraft).toBe(true);
      expect(draftInv.documentNumber.startsWith("DRAFT-")).toBe(true);
    } finally {
      harness.cleanup();
    }
  });
});
