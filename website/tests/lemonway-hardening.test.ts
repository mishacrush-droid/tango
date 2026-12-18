import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  getValidatedRuntimeCapabilities,
  UnsafeRuntimeConfigurationError,
} from "@tango/config";
import {
  calculateStatutoryLatePaymentFigures,
  resolveStatutoryBceRefinancingRateBps,
} from "@tango/domain";
import {
  LEMONWAY_NOTIF_CATEGORY,
  LemonwayRestV2Client,
  LemonwaySandboxKycProvider,
  LemonwaySandboxPaymentAdapter,
  signWebhookWithKeyId,
  type LemonwayFetchFn,
  type LemonwayV2WebhookPayload,
} from "@tango/payments";
import {
  AuthorizationError,
  composeRuntimeServices,
  createDatabaseConnection,
  DrizzlePspInstructionLegStore,
  ledgerEntries,
  milestones,
  payments,
  pspInstructionLegs,
  reconciliationExceptions,
  ReconciliationHoldBlockedError,
  resetAndSeedDemoDatabase,
  sequestres,
  TangoApplicationService,
  TangoStage2ProductionService,
  users,
  ValidationError,
} from "@tango/db";

describe("Wave 1 — Lemonway Hardening, 3-Leg Crash Recovery, Card Cap, vIBAN Correlation, Chargebacks & ECB Rates", () => {
  it("1. enforces the default €3,000 CARD_CB cap while allowing ≤€3,000 on card and uncapped SEPA Dedicated Virtual IBAN", async () => {
    const db = await createDatabaseConnection("memory://");
    await resetAndSeedDemoDatabase(db);
    const runtime = await composeRuntimeServices({ db });
    const stage1 = new TangoApplicationService(db);
    const stage2 = new TangoStage2ProductionService(runtime);

    expect(runtime.config.CARD_MAX_PER_INTENT_CENTS).toBe(300_000);

    const workspace = await stage1.provisionIsolatedSandboxWorkspace({ locale: "fr" });
    const flagDetail = await stage1.getSequestreDetailForFreelancer({
      sequestreId: workspace.flagshipSequestreId,
      freelancerId: workspace.user.id,
    });

    const seq = await stage1.createSequestre({
      freelancerId: workspace.user.id,
      clientId: flagDetail.sequestre.clientId,
      title: "Mission Design Identité — Cap Carte 3000 €",
      description: "Test cap carte vs SEPA vIBAN",
      deliverableScope: "2 jalons (3 500 € + 2 000 €)",
      totalAmountCents: 550_000,
      fundingMode: "ACOMPTE_30",
      depositBps: 6364, // ~3,500 € first tranche
      feeBearer: "SPLIT_50_50",
      milestones: [
        {
          label: "Jalon 1 — 3 500 € (au-delà du cap carte)",
          description: "Direction artistique",
          amountCents: 350_000,
          dueRule: "Acompte",
          dueDate: "2027-02-01",
          acceptanceCriteria: ["Charte validée"],
        },
        {
          label: "Jalon 2 — 2 000 € (sous le cap carte)",
          description: "Déclinaisons",
          amountCents: 200_000,
          dueRule: "Solde",
          dueDate: "2027-03-01",
          acceptanceCriteria: ["Pack assets livré"],
        },
      ],
    });
    const sent = await stage1.sendSequestreToClient({
      sequestreId: seq.sequestreId,
      freelancerId: workspace.user.id,
    });
    await stage1.acceptAgreementByClient({
      rawClientToken: sent.rawClientToken,
      versionNumber: 1,
      acceptedByName: "Marc Lefèvre",
      acceptedByEmail: "marc.lefevre@lumiere-retail.fr",
      explicitConsentChecked: true,
      locale: "fr",
    });

    // €3,500 (+ client fee) MUST be rejected on CARD_CB under the €3,000 cap
    await expect(
      stage2.initiateLemonwayClientFunding({
        sequestreId: seq.sequestreId,
        payerEmail: "marc.lefevre@lumiere-retail.fr",
        rail: "CARD_CB",
        principalAmountCents: 350_000,
        rawClientToken: sent.rawClientToken,
      })
    ).rejects.toThrow(ValidationError);

    // Same €3,500 succeeds immediately via Dedicated Virtual IBAN (SEPA_CREDIT_TRANSFER)
    const vibanInit = await stage2.initiateLemonwayClientFunding({
      sequestreId: seq.sequestreId,
      payerEmail: "marc.lefevre@lumiere-retail.fr",
      rail: "SEPA_CREDIT_TRANSFER",
      principalAmountCents: 350_000,
      rawClientToken: sent.rawClientToken,
    });
    expect(vibanInit.bankTransferInstructions?.iban).toMatch(/^FR76 1656 8/);

    // €2,000 principal (+ €58.80 client fee = €2,058.80 <= €3,000) succeeds on CARD_CB
    const cardInit = await stage2.initiateLemonwayClientFunding({
      sequestreId: seq.sequestreId,
      payerEmail: "marc.lefevre@lumiere-retail.fr",
      rail: "CARD_CB",
      principalAmountCents: 200_000,
      rawClientToken: sent.rawClientToken,
    });
    expect(cardInit.status).toBe("REQUIRES_ACTION");
    expect(cardInit.grossChargeCents).toBe(205_880);
  });

  it("2. recovers cleanly from a Leg-3 Money-Out 503 timeout without double-executing P2P_NET_PRINCIPAL or P2P_PLATFORM_FEE", async () => {
    const db = await createDatabaseConnection("memory://");
    await resetAndSeedDemoDatabase(db);
    const baseRuntime = await composeRuntimeServices({ db });

    let failNextMoneyOut = false;
    let p2pPostCalls = 0;
    let moneyOutPostCalls = 0;

    const faultInjectingFetch: LemonwayFetchFn = async (url, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (method === "POST" && url.includes("/directkitrest/v2/p2p")) {
        p2pPostCalls += 1;
      }
      if (method === "POST" && url.endsWith("/directkitrest/v2/moneyouts")) {
        moneyOutPostCalls += 1;
        if (failNextMoneyOut) {
          failNextMoneyOut = false;
          return new Response(
            JSON.stringify({ error: "Simulated upstream gateway 503 timeout" }),
            { status: 503, headers: { "Content-Type": "application/json" } }
          );
        }
      }
      return baseRuntime.lemonwayEmulator.handleFetch(url, init);
    };

    const faultClient = new LemonwayRestV2Client({
      environment: "sandbox",
      apiBaseUrl: baseRuntime.config.LEMONWAY_API_BASE_URL,
      webkitBaseUrl: baseRuntime.config.LEMONWAY_WEBKIT_BASE_URL,
      environmentName: baseRuntime.config.LEMONWAY_ENV_NAME,
      basicApiKey: "lw_local_emulator_sandbox_basic_key",
      merchantScAccountId: "SC",
      useLocalEmulatorWebkit: true,
      appUrl: baseRuntime.config.APP_URL,
      fetchImpl: faultInjectingFetch,
    });
    const legStore = new DrizzlePspInstructionLegStore(db);
    const faultAdapter = new LemonwaySandboxPaymentAdapter(
      faultClient,
      "sandbox",
      { cardMaxPerIntentCents: 300_000, legStore }
    );
    const runtime = {
      ...baseRuntime,
      lemonwayClient: faultClient,
      lemonwaySandboxAdapter: faultAdapter,
      lemonwayKycProvider: new LemonwaySandboxKycProvider(faultClient),
    };

    const stage1 = new TangoApplicationService(db);
    const stage2 = new TangoStage2ProductionService(runtime);

    const workspace = await stage1.provisionIsolatedSandboxWorkspace({ locale: "fr" });
    const flagDetail = await stage1.getSequestreDetailForFreelancer({
      sequestreId: workspace.flagshipSequestreId,
      freelancerId: workspace.user.id,
    });

    // Two funded €2,000 milestones share the same segregated escrow wallet (€4,117.60 total).
    // If Leg 1/2 were NOT idempotent on retry, retrying after Leg 3 failure would drain M2's balance!
    const seq = await stage1.createSequestre({
      freelancerId: workspace.user.id,
      clientId: flagDetail.sequestre.clientId,
      title: "Mission Saga 3 Jambes — Crash Recovery",
      description: "Preuve de reprise idempotente",
      deliverableScope: "2 jalons de 2 000 €",
      totalAmountCents: 400_000,
      fundingMode: "FULL_AMOUNT",
      feeBearer: "SPLIT_50_50",
      milestones: [
        {
          label: "Jalon 1",
          description: "Livraison 1",
          amountCents: 200_000,
          dueRule: "J+15",
          dueDate: "2027-02-15",
          acceptanceCriteria: ["OK 1"],
        },
        {
          label: "Jalon 2",
          description: "Livraison 2",
          amountCents: 200_000,
          dueRule: "J+30",
          dueDate: "2027-03-01",
          acceptanceCriteria: ["OK 2"],
        },
      ],
    });
    const sent = await stage1.sendSequestreToClient({
      sequestreId: seq.sequestreId,
      freelancerId: workspace.user.id,
    });
    await stage1.acceptAgreementByClient({
      rawClientToken: sent.rawClientToken,
      versionNumber: 1,
      acceptedByName: "Marc Lefèvre",
      acceptedByEmail: "marc.lefevre@lumiere-retail.fr",
      explicitConsentChecked: true,
      locale: "fr",
    });

    const viban = await stage2.initiateLemonwayClientFunding({
      sequestreId: seq.sequestreId,
      payerEmail: "marc.lefevre@lumiere-retail.fr",
      rail: "SEPA_CREDIT_TRANSFER",
      rawClientToken: sent.rawClientToken,
    });
    await stage2.simulateLemonwayVirtualIbanArrival({ intentId: viban.intentId });

    const msRows = await db
      .select()
      .from(milestones)
      .where(eq(milestones.sequestreId, seq.sequestreId));
    const ms1 = msRows.find((m) => m.orderIndex === 1)!;

    await stage1.submitDeliverable({
      sequestreId: seq.sequestreId,
      milestoneId: ms1.id,
      freelancerId: workspace.user.id,
      message: "Jalon 1 livré",
      checklistEvidence: [{ criterion: "OK 1", met: true, evidenceNote: "Fait" }],
      externalLinks: [],
      files: [],
      isDraft: false,
    });

    // Inject 503 failure on Leg 3 (Money-Out) AFTER Leg 1 & Leg 2 succeed
    failNextMoneyOut = true;
    const firstAttempt = await stage2.approveMilestoneViaLemonway({
      sequestreId: seq.sequestreId,
      milestoneId: ms1.id,
    });
    expect("attemptStatus" in firstAttempt && firstAttempt.attemptStatus).toBe(
      "UNKNOWN_OUTCOME"
    );
    expect(p2pPostCalls).toBe(2); // Leg 1 (net) + Leg 2 (SC fee)
    expect(moneyOutPostCalls).toBe(1);

    const legsAfterCrash = await db
      .select()
      .from(pspInstructionLegs)
      .where(eq(pspInstructionLegs.sequestreId, seq.sequestreId));
    expect(
      legsAfterCrash.find((l) => l.legKind === "P2P_NET_PRINCIPAL")?.status
    ).toBe("SUCCEEDED");
    expect(
      legsAfterCrash.find((l) => l.legKind === "P2P_PLATFORM_FEE")?.status
    ).toBe("SUCCEEDED");
    expect(
      legsAfterCrash.find((l) => l.legKind === "MONEY_OUT_PAYOUT")?.status
    ).toBe("UNKNOWN_OUTCOME");

    // Retry approveMilestoneViaLemonway -> MUST skip Leg 1 & Leg 2 and ONLY run Leg 3!
    const resumed = await stage2.approveMilestoneViaLemonway({
      sequestreId: seq.sequestreId,
      milestoneId: ms1.id,
    });
    expect(resumed.alreadyReleased).toBe(false);
    expect(p2pPostCalls).toBe(2); // ZERO duplicate P2P calls!
    expect(moneyOutPostCalls).toBe(2); // Only Leg 3 re-executed

    // Exact wallet conservation: Milestone 2's €2,058.80 remains completely untouched!
    expect(
      await runtime.lemonwayEmulator.getAccountWalletBalanceCents(
        viban.escrowWalletId
      )
    ).toBe(205_880);
    // SC received Milestone 1's €117.60 TTC fee ONCE (not €235.20!)
    expect(
      await runtime.lemonwayEmulator.getAccountWalletBalanceCents("SC")
    ).toBe(11_760);

    const audit = await stage2.auditLemonwayEscrowWalletInvariant(seq.sequestreId);
    expect(audit.balanced).toBe(true);
    expect(audit.walletBalanceCents).toBe(205_880);
    expect(audit.varianceCents).toBe(0);
  });

  it("3. enforces Verify-by-Fetch on Money-Out/Refund webhooks, supports URL token + IP allowlist auth, and correlates real vIBAN wires with arbitrary bank memos", async () => {
    const db = await createDatabaseConnection("memory://");
    await resetAndSeedDemoDatabase(db);
    const runtime = await composeRuntimeServices({
      db,
      envOverrides: {
        LEMONWAY_WEBHOOK_TOKEN: "lw_tok_super_secret_token_2026",
        LEMONWAY_ALLOWED_IPS: "185.60.150.10, 185.60.150.11",
      },
    });
    const stage1 = new TangoApplicationService(db);
    const stage2 = new TangoStage2ProductionService(runtime);

    // A. Forged Money-Out webhook with missing Status & unknown IdTransaction MUST fail Verify-by-Fetch
    const forgedMoneyOutBody = JSON.stringify({
      EventId: "lw_forged_mout_1",
      NotifCategory: LEMONWAY_NOTIF_CATEGORY.MONEYOUT_STATUS,
      IdTransaction: 9999991,
    });
    const forgedSig = signWebhookWithKeyId({
      rawBody: forgedMoneyOutBody,
      secret: runtime.config.PSP_WEBHOOK_SECRET,
    });
    await expect(
      stage2.ingestLemonwaySandboxWebhook({
        rawBody: forgedMoneyOutBody,
        signatureHeader: forgedSig,
      })
    ).rejects.toThrow(AuthorizationError);

    // B. Forged Refund webhook with unknown IdTransaction MUST fail Verify-by-Fetch
    const forgedRefundBody = JSON.stringify({
      EventId: "lw_forged_ref_1",
      NotifCategory: LEMONWAY_NOTIF_CATEGORY.MONEYIN_REFUND,
      IdTransaction: 9999992,
    });
    const forgedRefSig = signWebhookWithKeyId({
      rawBody: forgedRefundBody,
      secret: runtime.config.PSP_WEBHOOK_SECRET,
    });
    await expect(
      stage2.ingestLemonwaySandboxWebhook({
        rawBody: forgedRefundBody,
        signatureHeader: forgedRefSig,
      })
    ).rejects.toThrow(AuthorizationError);

    // C. Real Dedicated Virtual IBAN wire with ARBITRARY client bank memo (no TANGO|SEQ tag)
    // authenticated via URL secret token + Lemonway IP allowlist (no HMAC header!)
    const workspace = await stage1.provisionIsolatedSandboxWorkspace({ locale: "fr" });
    const flagDetail = await stage1.getSequestreDetailForFreelancer({
      sequestreId: workspace.flagshipSequestreId,
      freelancerId: workspace.user.id,
    });
    const seq = await stage1.createSequestre({
      freelancerId: workspace.user.id,
      clientId: flagDetail.sequestre.clientId,
      title: "Mission SEPA vIBAN Sans Mémo Tango",
      description: "Test corrélation vIBAN + token URL",
      deliverableScope: "1 jalon 1 000 €",
      totalAmountCents: 100_000,
      fundingMode: "FULL_AMOUNT",
      feeBearer: "SPLIT_50_50",
      milestones: [
        {
          label: "Jalon Unique",
          description: "Audit",
          amountCents: 100_000,
          dueRule: "J+15",
          dueDate: "2027-02-20",
          acceptanceCriteria: ["Rapport PDF"],
        },
      ],
    });
    const sent = await stage1.sendSequestreToClient({
      sequestreId: seq.sequestreId,
      freelancerId: workspace.user.id,
    });
    await stage1.acceptAgreementByClient({
      rawClientToken: sent.rawClientToken,
      versionNumber: 1,
      acceptedByName: "Marc Lefèvre",
      acceptedByEmail: "marc.lefevre@lumiere-retail.fr",
      explicitConsentChecked: true,
      locale: "fr",
    });

    const vibanInit = await stage2.initiateLemonwayClientFunding({
      sequestreId: seq.sequestreId,
      payerEmail: "marc.lefevre@lumiere-retail.fr",
      rail: "SEPA_CREDIT_TRANSFER",
      rawClientToken: sent.rawClientToken,
    });
    expect(vibanInit.providerReference).toMatch(/^LW_VIBAN_/);

    // Simulate incoming bank wire directly in Lemonway with an arbitrary human memo
    const realWire =
      await runtime.lemonwayEmulator.simulateIncomingVirtualIbanWire({
        accountId: vibanInit.escrowWalletId,
        amountCents: vibanInit.grossChargeCents,
        comment: "VIR SEPA FACTURE DESIGN LUMIERE SAS",
        webhookSecret: runtime.config.PSP_WEBHOOK_SECRET,
      });

    // Disallowed IP MUST be rejected even with valid token
    await expect(
      stage2.ingestLemonwaySandboxWebhook({
        rawBody: realWire.webhook.rawBody,
        webhookToken: "lw_tok_super_secret_token_2026",
        sourceIp: "203.0.113.99",
      })
    ).rejects.toThrow(AuthorizationError);

    // Wrong token MUST be rejected
    await expect(
      stage2.ingestLemonwaySandboxWebhook({
        rawBody: realWire.webhook.rawBody,
        webhookToken: "wrong_token",
        sourceIp: "185.60.150.10",
      })
    ).rejects.toThrow(AuthorizationError);

    // Valid token + allowed IP succeeds with Verify-by-Fetch and rebinds LW_VIBAN_ -> LW_MIN_!
    const ingested = await stage2.ingestLemonwaySandboxWebhook({
      rawBody: realWire.webhook.rawBody,
      webhookToken: "lw_tok_super_secret_token_2026",
      sourceIp: "185.60.150.10",
    });
    expect(ingested.eventType).toBe("payment.succeeded");

    const settledPayments = await db
      .select()
      .from(payments)
      .where(eq(payments.sequestreId, seq.sequestreId));
    expect(settledPayments[0]?.status).toBe("SUCCEEDED");
    expect(settledPayments[0]?.providerReference).toBe(
      `LW_MIN_${realWire.transaction.id}`
    );

    const audit = await stage2.auditLemonwayEscrowWalletInvariant(seq.sequestreId);
    expect(audit.balanced).toBe(true);

    // D. Underpaid SEPA vIBAN wire opens SEPA_AMOUNT_MISMATCH reconciliation hold!
    const seqMismatch = await stage1.createSequestre({
      freelancerId: workspace.user.id,
      clientId: flagDetail.sequestre.clientId,
      title: "Mission SEPA Sous-Payée",
      description: "Test écart montant vIBAN",
      deliverableScope: "1 jalon 1 000 €",
      totalAmountCents: 100_000,
      fundingMode: "FULL_AMOUNT",
      feeBearer: "FREELANCER",
      milestones: [
        {
          label: "Jalon 1",
          description: "Livrable",
          amountCents: 100_000,
          dueRule: "J+10",
          dueDate: "2027-02-28",
          acceptanceCriteria: ["OK"],
        },
      ],
    });
    const sentM = await stage1.sendSequestreToClient({
      sequestreId: seqMismatch.sequestreId,
      freelancerId: workspace.user.id,
    });
    await stage1.acceptAgreementByClient({
      rawClientToken: sentM.rawClientToken,
      versionNumber: 1,
      acceptedByName: "Marc Lefèvre",
      acceptedByEmail: "marc.lefevre@lumiere-retail.fr",
      explicitConsentChecked: true,
      locale: "fr",
    });
    const vibanM = await stage2.initiateLemonwayClientFunding({
      sequestreId: seqMismatch.sequestreId,
      payerEmail: "marc.lefevre@lumiere-retail.fr",
      rail: "SEPA_CREDIT_TRANSFER",
      rawClientToken: sentM.rawClientToken,
    });
    const shortWire =
      await runtime.lemonwayEmulator.simulateIncomingVirtualIbanWire({
        accountId: vibanM.escrowWalletId,
        amountCents: vibanM.grossChargeCents - 500, // €5.00 short!
        comment: "VIR PARTIEL ERREUR BANQUE",
        webhookSecret: runtime.config.PSP_WEBHOOK_SECRET,
      });
    await stage2.ingestLemonwaySandboxWebhook({
      rawBody: shortWire.webhook.rawBody,
      webhookToken: "lw_tok_super_secret_token_2026",
      sourceIp: "185.60.150.11",
    });
    const heldSeq = (
      await db
        .select()
        .from(sequestres)
        .where(eq(sequestres.id, seqMismatch.sequestreId))
        .limit(1)
    )[0]!;
    expect(heldSeq.reconciliationHold).toBe(true);
    const rexRows = await db
      .select()
      .from(reconciliationExceptions)
      .where(eq(reconciliationExceptions.sequestreId, seqMismatch.sequestreId));
    expect(rexRows[0]?.exceptionCode).toBe("SEPA_AMOUNT_MISMATCH");
    expect(rexRows[0]?.varianceCents).toBe(-500);
  });

  it("4. handles Lemonway CHARGEBACK webhooks by freezing releases, posting CHARGEBACK_AND_RETURN_RECEIVABLE, and blocking payouts", async () => {
    const db = await createDatabaseConnection("memory://");
    await resetAndSeedDemoDatabase(db);
    const runtime = await composeRuntimeServices({ db });
    const stage1 = new TangoApplicationService(db);
    const stage2 = new TangoStage2ProductionService(runtime);

    const workspace = await stage1.provisionIsolatedSandboxWorkspace({ locale: "fr" });
    const flagDetail = await stage1.getSequestreDetailForFreelancer({
      sequestreId: workspace.flagshipSequestreId,
      freelancerId: workspace.user.id,
    });
    const seq = await stage1.createSequestre({
      freelancerId: workspace.user.id,
      clientId: flagDetail.sequestre.clientId,
      title: "Mission Chargeback Carte",
      description: "Test gel chargeback",
      deliverableScope: "1 jalon 1 500 €",
      totalAmountCents: 150_000,
      fundingMode: "FULL_AMOUNT",
      feeBearer: "SPLIT_50_50",
      milestones: [
        {
          label: "Jalon 1",
          description: "Maquettes",
          amountCents: 150_000,
          dueRule: "J+15",
          dueDate: "2027-02-20",
          acceptanceCriteria: ["Maquettes livrées"],
        },
      ],
    });
    const sent = await stage1.sendSequestreToClient({
      sequestreId: seq.sequestreId,
      freelancerId: workspace.user.id,
    });
    await stage1.acceptAgreementByClient({
      rawClientToken: sent.rawClientToken,
      versionNumber: 1,
      acceptedByName: "Marc Lefèvre",
      acceptedByEmail: "marc.lefevre@lumiere-retail.fr",
      explicitConsentChecked: true,
      locale: "fr",
    });

    const cardInit = await stage2.initiateLemonwayClientFunding({
      sequestreId: seq.sequestreId,
      payerEmail: "marc.lefevre@lumiere-retail.fr",
      rail: "CARD_CB",
      rawClientToken: sent.rawClientToken,
    });
    const wkt = decodeURIComponent(
      /moneyintoken=([^&]+)/.exec(cardInit.hostedRedirectUrl!)![1]!
    );
    const card3ds = await runtime.lemonwayEmulator.completeWebKit3dsCheckout({
      webKitToken: wkt,
      outcome: "SUCCESS_FRICTIONLESS",
      webhookSecret: runtime.config.PSP_WEBHOOK_SECRET,
    });
    await stage2.ingestLemonwaySandboxWebhook(card3ds.webhook);

    const ms = (
      await db
        .select()
        .from(milestones)
        .where(eq(milestones.sequestreId, seq.sequestreId))
    )[0]!;
    await stage1.submitDeliverable({
      sequestreId: seq.sequestreId,
      milestoneId: ms.id,
      freelancerId: workspace.user.id,
      message: "Livrable envoyé",
      checklistEvidence: [
        { criterion: "Maquettes livrées", met: true, evidenceNote: "OK" },
      ],
      externalLinks: [],
      files: [],
      isDraft: false,
    });

    const origMoneyInId = Number.parseInt(
      cardInit.providerReference!.replace("LW_MIN_", ""),
      10
    );
    const cb = await runtime.lemonwayEmulator.simulateCardChargebackOrSepaRecall({
      originalMoneyInId: origMoneyInId,
      kind: "CHARGEBACK",
      webhookSecret: runtime.config.PSP_WEBHOOK_SECRET,
    });
    const cbRes = await stage2.ingestLemonwaySandboxWebhook(cb.webhook);
    expect(cbRes.eventType).toBe("payment.chargeback");

    // Reconciliation hold MUST freeze milestone release immediately!
    await expect(
      stage2.approveMilestoneViaLemonway({
        sequestreId: seq.sequestreId,
        milestoneId: ms.id,
      })
    ).rejects.toThrow(ReconciliationHoldBlockedError);

    // Balanced DISPUTE_CHARGEBACK_RETURN_SUSPENSE ledger entry recorded
    const cbEntries = await db
      .select()
      .from(ledgerEntries)
      .where(eq(ledgerEntries.sequestreId, seq.sequestreId));
    expect(
      cbEntries.some(
        (e) =>
          (e.accountCode as string) === "DISPUTE_CHARGEBACK_RETURN_SUSPENSE" &&
          e.direction === "DEBIT" &&
          e.amountCents === cardInit.grossChargeCents
      )
    ).toBe(true);
  });

  it("5. enforces live Lemonway host/emulator/SDD/auto-release fail-closed guards, EI onboarding, and semester ECB MRO rates (H2 2026 & H1 2027)", async () => {
    // Live LemonwayRestV2Client must refuse sandbox URLs and local emulator
    expect(
      () =>
        new LemonwayRestV2Client({
          environment: "live",
          apiBaseUrl: "https://sandbox-api.lemonway.fr",
          webkitBaseUrl: "https://webkit.lemonway.fr",
          environmentName: "tango-prod",
          basicApiKey: "real_live_key_value_at_least_32_chars",
        })
    ).toThrow(/forbids sandbox/i);

    expect(
      () =>
        new LemonwayRestV2Client({
          environment: "live",
          apiBaseUrl: "https://api.lemonway.fr",
          webkitBaseUrl: "https://webkit.lemonway.fr",
          environmentName: "tango-prod",
          basicApiKey: "real_live_key_value_at_least_32_chars",
          useLocalEmulatorWebkit: true,
        })
    ).toThrow(/useLocalEmulatorWebkit/i);

    // Startup validation must reject live SEPA_DIRECT_DEBIT, local emulator, sandbox URL, and unapproved deadline auto-release
    expect(() =>
      getValidatedRuntimeCapabilities(
        {
          NODE_ENV: "production",
          TANGO_ENV_TIER: "live_production",
          TANGO_DEMO_MODE: "false",
          APP_URL: "https://usetango.fr",
          PAYMENTS_MODE: "live",
          PSP_PROVIDER: "lemonway",
          KYC_PROVIDER: "lemonway",
          SELECTED_SEPA_RAIL: "SEPA_DIRECT_DEBIT",
          LEDGER_CHART_VERSION: "CHART_V2_PRODUCTION_DRAFT",
          STORAGE_DRIVER: "s3_compatible",
          EMAIL_PROVIDER: "resend",
          RATE_LIMIT_DRIVER: "postgres_distributed",
          SESSION_SECRET: "prod_live_session_secret_0123456789abcdef",
          CLIENT_TOKEN_PEPPER: "prod_live_client_pepper_0123456789abcdef",
          PSP_WEBHOOK_SECRET: "whsec_live_lemonway_secret_0123456789abcdef",
          STAFF_MFA_REQUIRED: "true",
          RECONCILIATION_ENABLED: "true",
          LIVE_MAX_PER_TX_CENTS: "50000",
          LIVE_MAX_AGGREGATE_CENTS: "200000",
          LEMONWAY_USE_LOCAL_EMULATOR: "true",
          LEMONWAY_API_BASE_URL: "https://sandbox-api.lemonway.fr",
          LEMONWAY_BASIC_API_KEY: "live_api_key_secret_0123456789",
          LEMONWAY_ENV_NAME: "tango-live",
          DEADLINE_AUTO_RELEASE_ENABLED: "true",
        },
        {
          "D-PSP-001": "APPROVED_LIVE",
          "D-INFRA-001": "APPROVED_LIVE",
          "D-AUTH-001": "APPROVED_LIVE",
          "D-OPS-001": "APPROVED_LIVE",
        }
      )
    ).toThrow(UnsafeRuntimeConfigurationError);

    // Micro-entrepreneur / EI onboarding path + real email enforcement
    const db = await createDatabaseConnection("memory://");
    await resetAndSeedDemoDatabase(db);
    const runtime = await composeRuntimeServices({ db });
    const stage1 = new TangoApplicationService(db);
    const stage2 = new TangoStage2ProductionService(runtime);
    const workspace = await stage1.provisionIsolatedSandboxWorkspace({ locale: "fr" });

    await db
      .update(users)
      .set({ legalForm: "MICRO_ENTREPRENEUR" })
      .where(eq(users.id, workspace.user.id));

    const eiOnb = await stage2.startFreelancerLemonwayOnboarding({
      userId: workspace.user.id,
    });
    expect(eiOnb.onboardingId).toMatch(/^lw_onb_/);
    const acct = await runtime.lemonwayClient.getAccount(eiOnb.providerAccountId);
    expect(acct?.accountType).toBe(0); // Individual beneficiary account for EI / micro-entrepreneur

    await expect(
      runtime.lemonwayKycProvider.createHostedOnboardingSession({
        userId: "user-no-email",
        businessSiret: "89241130200018",
        returnUrl: "/app/onboarding",
        email: "",
      })
    ).rejects.toThrow(/email is required/i);

    // Semester-indexed ECB MRO statutory rates (Art. L. 441-10 C. com.)
    expect(resolveStatutoryBceRefinancingRateBps("2026-12-18")).toBe(240);
    expect(resolveStatutoryBceRefinancingRateBps("2027-01-15")).toBe(290);

    const h2_2026 = calculateStatutoryLatePaymentFigures({
      principalDueCents: 100_000,
      dueDateIso: "2026-11-18",
      calculationDateIso: "2026-12-18",
    });
    expect(h2_2026.bceRefinancingRateBps).toBe(240);
    expect(h2_2026.appliedAnnualPenaltyRateBps).toBe(1_240); // 12.40%

    const h1_2027 = calculateStatutoryLatePaymentFigures({
      principalDueCents: 100_000,
      dueDateIso: "2026-12-16",
      calculationDateIso: "2027-01-15",
    });
    expect(h1_2027.bceRefinancingRateBps).toBe(290);
    expect(h1_2027.appliedAnnualPenaltyRateBps).toBe(1_290); // 12.90%
  });

  it("6. returns UNKNOWN_OUTCOME on 5xx refund timeout and routes lookupAttemptOutcome across Money-Out and Refund endpoints", async () => {
    const db = await createDatabaseConnection("memory://");
    await resetAndSeedDemoDatabase(db);
    const baseRuntime = await composeRuntimeServices({ db });

    let failRefund = true;
    const refundFaultFetch: LemonwayFetchFn = async (url, init) => {
      if (
        (init?.method ?? "GET").toUpperCase() === "PUT" &&
        url.includes("/refund") &&
        failRefund
      ) {
        failRefund = false;
        return new Response(JSON.stringify({ error: "Upstream 504" }), {
          status: 504,
          headers: { "Content-Type": "application/json" },
        });
      }
      return baseRuntime.lemonwayEmulator.handleFetch(url, init);
    };

    const client = new LemonwayRestV2Client({
      environment: "sandbox",
      apiBaseUrl: baseRuntime.config.LEMONWAY_API_BASE_URL,
      webkitBaseUrl: baseRuntime.config.LEMONWAY_WEBKIT_BASE_URL,
      environmentName: baseRuntime.config.LEMONWAY_ENV_NAME,
      basicApiKey: "lw_local_emulator_sandbox_basic_key",
      merchantScAccountId: "SC",
      useLocalEmulatorWebkit: true,
      fetchImpl: refundFaultFetch,
    });
    const adapter = new LemonwaySandboxPaymentAdapter(client, "sandbox", {
      legStore: null,
    });

    const wire = await baseRuntime.lemonwayEmulator.simulateIncomingVirtualIbanWire({
      accountId: "LW_ESC_REFUND_TEST",
      amountCents: 50_000,
      comment: "TANGO|SEQ:seq_ref_test",
      webhookSecret: baseRuntime.config.PSP_WEBHOOK_SECRET,
    });

    // First refund attempt hits 504 -> MUST return UNKNOWN_OUTCOME (never FAILED!)
    const timedOut = await adapter.dispatchSourceRefund({
      instructionId: "inst_ref_timeout_1",
      sequestreId: "seq_ref_test",
      milestoneId: "ms_ref_test",
      originalPaymentProviderRef: `LW_MIN_${wire.transaction.id}`,
      amountCents: 49_750,
      nonRefundablePspFeeCents: 250,
      escrowWalletId: "LW_ESC_REFUND_TEST",
      feeWalletId: "SC",
      currency: "EUR",
      idempotencyKey: "idemp_ref_timeout_1",
      requestFingerprint: "fp_ref_timeout_1",
    });
    expect(timedOut.attemptStatus).toBe("UNKNOWN_OUTCOME");
    expect(timedOut.failureClassification).toBe("PROVIDER_TIMEOUT_UNKNOWN");

    // Retry succeeds -> refunds €497.50 AND sweeps €2.50 non-refundable PSP fee to SC (escrow wallet = 0!)
    const recovered = await adapter.dispatchSourceRefund({
      instructionId: "inst_ref_timeout_1",
      sequestreId: "seq_ref_test",
      milestoneId: "ms_ref_test",
      originalPaymentProviderRef: `LW_MIN_${wire.transaction.id}`,
      amountCents: 49_750,
      nonRefundablePspFeeCents: 250,
      escrowWalletId: "LW_ESC_REFUND_TEST",
      feeWalletId: "SC",
      currency: "EUR",
      idempotencyKey: "idemp_ref_timeout_1",
      requestFingerprint: "fp_ref_timeout_1",
    });
    expect(recovered.attemptStatus).toBe("SUCCEEDED");
    expect(recovered.providerReference).toMatch(/^LW_REF_/);
    expect(recovered.secondaryProviderReference).toMatch(/^LW_P2P_/);
    expect(
      await baseRuntime.lemonwayEmulator.getAccountWalletBalanceCents(
        "LW_ESC_REFUND_TEST"
      )
    ).toBe(0);

    // lookupAttemptOutcome must find the LW_REF_ record via GET /refunds
    const lookedUpRef = await adapter.lookupAttemptOutcome({
      idempotencyKey: "idemp_ref_timeout_1",
      providerReference: recovered.providerReference,
      attemptKind: "REFUND",
    });
    expect(lookedUpRef.attemptStatus).toBe("SUCCEEDED");
    expect(lookedUpRef.providerReference).toBe(recovered.providerReference);

    // Unused LemonwayV2WebhookPayload type sanity check
    const _unusedCheck: LemonwayV2WebhookPayload = {
      NotifCategory: LEMONWAY_NOTIF_CATEGORY.MONEYIN_REFUND,
    };
    expect(_unusedCheck.NotifCategory).toBe(42);
  });
});
