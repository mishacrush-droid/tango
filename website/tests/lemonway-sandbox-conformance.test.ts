import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  getValidatedRuntimeCapabilities,
  UnsafeRuntimeConfigurationError,
} from "@tango/config";
import {
  composeRuntimeServices,
  createDatabaseConnection,
  ledgerEntries,
  ledgerTransactions,
  milestones,
  resetAndSeedDemoDatabase,
  TangoApplicationService,
  TangoStage2ProductionService,
} from "@tango/db";
import { computeDerivedLedgerBalances } from "@tango/ledger";

describe("Lemonway REST API v2 Sandbox Conformance (R1) — OAuth2, WebKit 3DS, Virtual IBAN, 2-Leg P2P/SC & CHART_V2", () => {
  it("1. promotes runtime capability snapshot to R1 strictly in sandbox mode and continues failing closed in live mode", () => {
    const r1 = getValidatedRuntimeCapabilities({
      TANGO_ENV_TIER: "sandbox_staging",
      TANGO_DEMO_MODE: "false",
      PAYMENTS_MODE: "sandbox",
      PSP_PROVIDER: "lemonway",
      KYC_PROVIDER: "lemonway",
      SELECTED_SEPA_RAIL: "SEPA_CREDIT_TRANSFER",
      LEDGER_CHART_VERSION: "CHART_V2_PRODUCTION_DRAFT",
      FUNDING_ENABLED: "true",
      RELEASE_ENABLED: "true",
      REFUND_ENABLED: "true",
      FEE_COLLECTION_ENABLED: "true",
      D_PSP_001_SANDBOX_APPROVED: "true",
      D_FEE_001_SANDBOX_APPROVED: "true",
    });

    expect(r1.capabilities.releaseLevel).toBe("R1");
    expect(r1.capabilities.paymentsMode).toBe("sandbox");
    expect(r1.capabilities.feeCollectionEnabled).toBe(true);
    expect(r1.capabilities.blockedDecisions).not.toContain("D-PSP-001");
    expect(r1.capabilities.blockedDecisions).not.toContain("D-FEE-001");

    // Sandbox flags must NEVER authorize live money mode
    expect(() =>
      getValidatedRuntimeCapabilities({
        NODE_ENV: "production",
        TANGO_ENV_TIER: "live_production",
        TANGO_DEMO_MODE: "false",
        APP_URL: "https://tangopay.fr",
        PAYMENTS_MODE: "live",
        PSP_PROVIDER: "lemonway",
        KYC_PROVIDER: "lemonway",
        D_PSP_001_SANDBOX_APPROVED: "true",
        D_FEE_001_SANDBOX_APPROVED: "true",
      })
    ).toThrow(UnsafeRuntimeConfigurationError);
  });

  it("2. enforces Lemonway OAuth2 Bearer caching, automatic 401 token refresh, and mandatory PSU-IP-Address header", async () => {
    const db = await createDatabaseConnection("memory://");
    await resetAndSeedDemoDatabase(db);
    const runtime = await composeRuntimeServices({ db });

    // First call fetches OAuth token #1
    const acct1 = await runtime.lemonwayClient.ensureEscrowAccount({
      escrowAccountId: "LW_ESC_OAUTH_TEST",
      sequestreId: "seq-oauth-test",
      payerEmail: "payer@lumiere.fr",
    });
    expect(acct1.id).toBe("LW_ESC_OAUTH_TEST");
    expect(runtime.lemonwayClient.tokenManager.tokenFetchCount).toBe(1);

    // Second call reuses cached Bearer token without re-hitting /oauth/token
    const fetched = await runtime.lemonwayClient.getAccount("LW_ESC_OAUTH_TEST");
    expect(fetched?.id).toBe("LW_ESC_OAUTH_TEST");
    expect(runtime.lemonwayClient.tokenManager.tokenFetchCount).toBe(1);

    // Simulate expired/unknown Bearer token -> client must refresh transparently on 401
    (
      runtime.lemonwayClient.tokenManager as unknown as {
        cachedAccessToken: string;
      }
    ).cachedAccessToken = "lw_expired_stale_token";
    const fetchedAfter401 =
      await runtime.lemonwayClient.getAccount("LW_ESC_OAUTH_TEST");
    expect(fetchedAfter401?.id).toBe("LW_ESC_OAUTH_TEST");
    expect(runtime.lemonwayClient.tokenManager.tokenFetchCount).toBe(2);

    // Direct call missing PSU-IP-Address must fail with 400
    const token = await runtime.lemonwayClient.tokenManager.getAccessToken();
    const badHeaderRes = await runtime.lemonwayEmulator.handleFetch(
      "https://sandbox-api.lemonway.fr/mb/tango-sandbox/dev/directkitrest/v2/accounts/LW_ESC_OAUTH_TEST",
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );
    expect(badHeaderRes.status).toBe(400);
  });

  it("3. executes full €12,000 30/40/30 SPLIT_50_50 lifecycle: Hosted KYC Status 5 IBAN -> Card WebKit 3DS -> 2-leg P2P + SC Fee + MoneyOut -> Virtual IBAN SEPA Wire & Refund", async () => {
    const db = await createDatabaseConnection("memory://");
    await resetAndSeedDemoDatabase(db);
    // Explicitly raise card cap above default €3,000 in this legacy €12k 30/40/30 vector
    // (default €3,000 cap rejection is verified in tests/lemonway-hardening.test.ts).
    const runtime = await composeRuntimeServices({
      db,
      envOverrides: { CARD_MAX_PER_INTENT_CENTS: "500000" },
    });
    const stage1 = new TangoApplicationService(db);
    const stage2 = new TangoStage2ProductionService(runtime);

    // 1. Provision isolated freelancer & complete Lemonway Hosted Onboarding + Status-5 Payout IBAN
    const workspace = await stage1.provisionIsolatedSandboxWorkspace({
      locale: "fr",
    });
    const onb = await stage2.startFreelancerLemonwayOnboarding({
      userId: workspace.user.id,
    });
    expect(onb.providerAccountId).toMatch(/^LW_FRE_/);
    expect(onb.onboardingId).toMatch(/^lw_onb_/);

    const onbDone = await runtime.lemonwayEmulator.completeHostedOnboarding({
      onboardingId: onb.onboardingId,
      rawTestIban: "FR7630004000031234567890189",
      bic: "BNPAFRPPXXX",
      outcome: "VERIFIED",
      webhookSecret: runtime.config.PSP_WEBHOOK_SECRET,
    });
    expect(onbDone.maskedIban).toBe("FR76 •••• •••• •••• 0189");
    await stage2.ingestLemonwaySandboxWebhook(onbDone.webhook);

    const syncedKyc = await stage2.syncFreelancerLemonwayKyc({
      userId: workspace.user.id,
    });
    expect(syncedKyc.kycStatus).toBe("VERIFIED");
    expect(syncedKyc.canReceiveFreelancerPayout).toBe(true);
    expect(syncedKyc.ibanStatus).toBe(5);

    // 2. Create €12,000 30/40/30 ACOMPTE_30 SPLIT_50_50 agreement & accept v1
    const flagDetail = await stage1.getSequestreDetailForFreelancer({
      sequestreId: workspace.flagshipSequestreId,
      freelancerId: workspace.user.id,
    });
    const createdSeq = await stage1.createSequestre({
      freelancerId: workspace.user.id,
      clientId: flagDetail.sequestre.clientId,
      title: "Refonte Plateforme E-Commerce Lemonway v2",
      description: "Architecture headless & checkout",
      deliverableScope: "3 jalons 30/40/30",
      totalAmountCents: 1_200_000,
      fundingMode: "ACOMPTE_30",
      feeBearer: "SPLIT_50_50",
      milestones: [
        {
          label: "Jalon 1 — Architecture & Design System",
          description: "Maquettes Figma",
          amountCents: 360_000,
          dueRule: "Acompte 30%",
          dueDate: "2027-02-01",
          acceptanceCriteria: ["Maquettes validées"],
        },
        {
          label: "Jalon 2 — Développement Front & API",
          description: "Intégration Next.js",
          amountCents: 480_000,
          dueRule: "J+30",
          dueDate: "2027-03-01",
          acceptanceCriteria: ["Tests E2E verts"],
        },
        {
          label: "Jalon 3 — Mise en production",
          description: "Go-live",
          amountCents: 360_000,
          dueRule: "J+45",
          dueDate: "2027-03-15",
          acceptanceCriteria: ["Recette finale"],
        },
      ],
    });
    const sent = await stage1.sendSequestreToClient({
      sequestreId: createdSeq.sequestreId,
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

    // 3. Fund Milestone 1 (€3,600 principal + €105.84 client 50% share of 4.9% HT + 20% VAT = €3,705.84) via Card WebKit 3DS
    const cardInit = await stage2.initiateLemonwayClientFunding({
      sequestreId: createdSeq.sequestreId,
      payerEmail: "marc.lefevre@lumiere-retail.fr",
      rail: "CARD_CB",
      rawClientToken: sent.rawClientToken,
    });
    expect(cardInit.principalAmountCents).toBe(360_000);
    expect(cardInit.clientFeeShareTtcCents).toBe(10_584);
    expect(cardInit.grossChargeCents).toBe(370_584);
    expect(cardInit.status).toBe("REQUIRES_ACTION");
    expect(cardInit.hostedRedirectUrl).toContain("moneyintoken=lw_wkt_");

    const wktMatch = /moneyintoken=([^&]+)/.exec(cardInit.hostedRedirectUrl!);
    const webKitToken = decodeURIComponent(wktMatch![1]!);

    const card3ds = await runtime.lemonwayEmulator.completeWebKit3dsCheckout({
      webKitToken,
      outcome: "SUCCESS_FRICTIONLESS",
      webhookSecret: runtime.config.PSP_WEBHOOK_SECRET,
    });
    const firstIngest = await stage2.ingestLemonwaySandboxWebhook(card3ds.webhook);
    expect(firstIngest.alreadyProcessed).toBe(false);

    // Replaying exact same signed webhook must be idempotent
    const replayIngest = await stage2.ingestLemonwaySandboxWebhook(card3ds.webhook);
    expect(replayIngest.alreadyProcessed).toBe(true);

    // Escrow wallet now holds exact gross 370,584 cents
    expect(
      await runtime.lemonwayEmulator.getAccountWalletBalanceCents(
        cardInit.escrowWalletId
      )
    ).toBe(370_584);

    // 4. Submit Deliverable & Release Milestone 1 via Lemonway 2-leg P2P + MoneyOut
    const msList1 = await db
      .select()
      .from(milestones)
      .where(eq(milestones.sequestreId, createdSeq.sequestreId));
    const ms1 = msList1.find((m) => m.orderIndex === 1)!;
    const ms2 = msList1.find((m) => m.orderIndex === 2)!;
    expect(ms1.status).toBe("FUNDED");
    expect(ms1.fundedCents).toBe(360_000);

    await stage1.submitDeliverable({
      sequestreId: createdSeq.sequestreId,
      milestoneId: ms1.id,
      freelancerId: workspace.user.id,
      message: "Livrable Jalon 1 prêt",
      checklistEvidence: [
        {
          criterion: "Maquettes validées",
          met: true,
          evidenceNote: "Lien Figma livré",
        },
      ],
      externalLinks: [{ label: "Figma", url: "https://figma.com/file/demo" }],
      files: [],
      isDraft: false,
    });

    const release1 = await stage2.approveMilestoneViaLemonway({
      sequestreId: createdSeq.sequestreId,
      milestoneId: ms1.id,
    });
    expect(release1.principalReleasedCents).toBe(360_000);
    expect(release1.feeHtCents).toBe(17_640); // 4.9% HT of 3,600 € = 176.40 €
    expect(release1.vatCents).toBe(3_528); // 20% VAT = 35.28 €
    expect(release1.platformFeeTtcCents).toBe(21_168); // 211.68 € TTC transferred to SC
    expect(release1.netFreelancerPayoutCents).toBe(349_416); // 3,494.16 € paid out via MoneyOut

    // Exact wallet conservation across Escrow, Freelancer, and SC Merchant wallets!
    expect(
      await runtime.lemonwayEmulator.getAccountWalletBalanceCents(
        cardInit.escrowWalletId
      )
    ).toBe(0);
    expect(
      await runtime.lemonwayEmulator.getAccountWalletBalanceCents(
        onb.providerAccountId
      )
    ).toBe(0);
    expect(
      await runtime.lemonwayEmulator.getAccountWalletBalanceCents("SC")
    ).toBe(21_168);

    // 5. Fund Milestone 2 (€4,800 principal + €141.12 client share = €4,941.12) via Dedicated Virtual IBAN SEPA Wire
    const vibanInit = await stage2.initiateLemonwayClientFunding({
      sequestreId: createdSeq.sequestreId,
      payerEmail: "marc.lefevre@lumiere-retail.fr",
      rail: "SEPA_CREDIT_TRANSFER",
      rawClientToken: sent.rawClientToken,
    });
    expect(vibanInit.principalAmountCents).toBe(480_000);
    expect(vibanInit.clientFeeShareTtcCents).toBe(14_112);
    expect(vibanInit.grossChargeCents).toBe(494_112);
    expect(vibanInit.bankTransferInstructions?.iban).toMatch(/^FR76 1656 8/);
    expect(vibanInit.bankTransferInstructions?.bic).toBe("LEMWFR21XXX");

    await stage2.simulateLemonwayVirtualIbanArrival({
      intentId: vibanInit.intentId,
    });
    expect(
      await runtime.lemonwayEmulator.getAccountWalletBalanceCents(
        cardInit.escrowWalletId
      )
    ).toBe(494_112);

    // 6. Refund Milestone 2 deducting €2.50 (250c) non-refundable PSP bankwire fee (0 € Tango revenue recognized!)
    const refund2 = await stage2.refundMilestoneViaLemonway({
      sequestreId: createdSeq.sequestreId,
      milestoneId: ms2.id,
      nonRefundablePspFeeCents: 250,
    });
    expect(refund2.refundedPrincipalCents).toBe(480_000);
    expect(refund2.refundedClientFeeTtcCents).toBe(14_112);
    expect(refund2.netClientRefundCents).toBe(493_862);

    // P2P_PSP_FEE_RECOVERY sweeps the 250c retained PSP fee to SC so escrow wallet zeroes out!
    expect(
      await runtime.lemonwayEmulator.getAccountWalletBalanceCents(
        cardInit.escrowWalletId
      )
    ).toBe(0);
    expect(
      await runtime.lemonwayEmulator.getAccountWalletBalanceCents("SC")
    ).toBe(21_168 + 250);

    const walletAudit = await stage2.auditLemonwayEscrowWalletInvariant(
      createdSeq.sequestreId
    );
    expect(walletAudit.balanced).toBe(true);
    expect(walletAudit.varianceCents).toBe(0);

    // 7. Verify CHART_V2 ledger journals and derived balances are strictly balanced
    const txs = await db
      .select()
      .from(ledgerTransactions)
      .where(eq(ledgerTransactions.sequestreId, createdSeq.sequestreId));
    const entries = await db
      .select()
      .from(ledgerEntries)
      .where(eq(ledgerEntries.sequestreId, createdSeq.sequestreId));
    const finalMs = await db
      .select()
      .from(milestones)
      .where(eq(milestones.sequestreId, createdSeq.sequestreId));

    const assembled = txs.map((t) => ({
      id: t.id,
      sequestreId: t.sequestreId,
      milestoneId: t.milestoneId,
      transactionType: t.transactionType,
      originType: t.originType,
      originId: t.originId,
      description: t.description,
      currency: "EUR" as const,
      reversesTransactionId: t.reversesTransactionId,
      metadata: t.metadataJson,
      createdAt: t.createdAt,
      entries: entries
        .filter((e) => e.transactionId === t.id)
        .map((e) => ({
          id: e.id,
          transactionId: e.transactionId,
          sequestreId: e.sequestreId,
          milestoneId: e.milestoneId,
          accountCode: e.accountCode,
          direction: e.direction,
          amountCents: e.amountCents,
          currency: "EUR" as const,
          createdAt: e.createdAt,
        })),
    }));

    const derived = computeDerivedLedgerBalances(assembled, finalMs);
    expect(derived.isBalanced).toBe(true);
    expect(derived.cumulativeFundedCents).toBe(840_000); // 3,600 + 4,800
    expect(derived.releasedPrincipalCents).toBe(360_000);
    expect(derived.refundedPrincipalCents).toBe(480_000);
    expect(derived.securedPrincipalCents).toBe(0);

    // Revenue recognized strictly equals Milestone 1's 176.40 € HT + 35.28 € VAT (zero from refunded Milestone 2!)
    const totalRevenueHt = entries
      .filter((e) => (e.accountCode as string) === "TANGO_FEE_REVENUE_HT")
      .reduce((acc, e) => acc + e.amountCents, 0);
    const totalVat = entries
      .filter((e) => (e.accountCode as string) === "FR_VAT_COLLECTED_PAYABLE")
      .reduce((acc, e) => acc + e.amountCents, 0);
    expect(totalRevenueHt).toBe(17_640);
    expect(totalVat).toBe(3_528);
  });
});
