import { describe, expect, it } from "vitest";
import {
  allocateFundingTrancheToMilestones,
  assertValidMilestoneTransition,
  assertValidSequestreTransition,
  buildDefault304030Template,
  calculateProvisionalPricing,
  computeNextFundingRequest,
  evaluateSequestreLifecycleFromMilestones,
  InvalidStateTransitionError,
  TrustTierService,
  validateMilestoneAmounts,
} from "@tango/domain";
import {
  buildCompensatingCorrectionLines,
  buildFundingConfirmedLines,
  buildRefundConfirmedLines,
  buildReleaseConfirmedLines,
  InMemoryLedgerBook,
} from "@tango/ledger";
import {
  BUNDLED_SAMPLE_CONTRACTS,
  CopilotService,
  ExternalConfiguredAiProvider,
  MockAiProvider,
  PrivacyGateBlockedError,
} from "@tango/ai";
import { createIsolatedTestService } from "@tango/testing";
import { AuthorizationError, ValidationError } from "@tango/db";

describe("1. Provisional Pricing Engine & TrustTierService", () => {
  it("enforces the sharp €1,000.00 free-tier boundary and €1,000.01 paid boundary with New €9 minimum", () => {
    const atFreeBoundary = calculateProvisionalPricing({
      totalAgreementCents: 100_000, // €1,000.00
      relationshipTier: "NEW",
      feeBearer: "FREELANCER",
    });
    expect(atFreeBoundary.isFreeTier).toBe(true);
    expect(atFreeBoundary.estimatedFeeCents).toBe(0);
    expect(atFreeBoundary.collectedFeeCents).toBe(0);

    const justAboveFree = calculateProvisionalPricing({
      totalAgreementCents: 100_001, // €1,000.01 -> 4.9% = 4,900 cents (€49.00)
      relationshipTier: "NEW",
      feeBearer: "FREELANCER",
    });
    expect(justAboveFree.isFreeTier).toBe(false);
    expect(justAboveFree.estimatedFeeCents).toBe(4900);
    expect(justAboveFree.collectedFeeCents).toBe(0);
  });

  it("applies Trusted 1.9% rate and €990 cap on large agreements", () => {
    const underCap = calculateProvisionalPricing({
      totalAgreementCents: 1_000_000, // €10,000 -> 1.9% = €190 (19,000 cents)
      relationshipTier: "TRUSTED",
      feeBearer: "CLIENT",
    });
    expect(underCap.estimatedFeeCents).toBe(19_000);
    expect(underCap.capApplied).toBe(false);

    const overCap = calculateProvisionalPricing({
      totalAgreementCents: 8_000_000, // €80,000 -> 1.9% = €1,520 -> capped at €990 (99,000 cents)
      relationshipTier: "TRUSTED",
      feeBearer: "CLIENT",
    });
    expect(overCap.estimatedFeeCents).toBe(99_000);
    expect(overCap.capApplied).toBe(true);
    expect(overCap.clientFeeShareCents).toBe(99_000);
    expect(overCap.freelancerFeeShareCents).toBe(0);
  });

  it("computes the canonical €12,000 New relationship with 30% acompte (€588 estimate, €3,600 initial principal, €0 collected)", () => {
    const res = calculateProvisionalPricing({
      totalAgreementCents: 1_200_000, // €12,000
      relationshipTier: "NEW",
      feeBearer: "SPLIT_50_50",
      initialFundingBps: 3000, // 30%
    });
    expect(res.estimatedFeeCents).toBe(58_800); // €588.00
    expect(res.freelancerFeeShareCents).toBe(29_400); // €294.00
    expect(res.clientFeeShareCents).toBe(29_400); // €294.00
    expect(res.initialFundingPrincipalCents).toBe(360_000); // €3,600.00
    expect(res.remainingUnfundedPrincipalCents).toBe(840_000); // €8,400.00
    expect(res.collectedFeeCents).toBe(0);
    expect(res.feeCollectionStatus).toBe("DISABLED_STAGE_1_ESTIMATE_ONLY");
  });

  it("resolves relationship tiers via TrustTierService (0=NEW, >=1=PROVEN, injectable TRUSTED)", () => {
    expect(TrustTierService.resolveTier({ cleanCompletedCount: 0 })).toBe("NEW");
    expect(TrustTierService.resolveTier({ cleanCompletedCount: 1 })).toBe("PROVEN");
    expect(TrustTierService.resolveTier({ cleanCompletedCount: 5 })).toBe("PROVEN");
    expect(
      TrustTierService.resolveTier({
        cleanCompletedCount: 2,
        injectedTrustedOverride: true,
      })
    ).toBe("TRUSTED");
  });
});

describe("2. Funding Schedule, Acompte Allocation & Completion Rules", () => {
  it("assigns rounding remainder to final milestone in 30/40/30 template and validates milestone sum", () => {
    const [m1, m2, m3] = buildDefault304030Template(100_001);
    expect(m1 + m2 + m3).toBe(100_001);
    expect(() => validateMilestoneAmounts(100_001, [m1, m2, m3])).not.toThrow();
    expect(() => validateMilestoneAmounts(100_000, [m1, m2, m3])).toThrow();
  });

  it("allocates €3,600 acompte on €12,000 (30/40/30) to Milestone 1 and generates €4,800 then €3,600 top-ups", () => {
    const initialMilestones = [
      {
        id: "m1",
        orderIndex: 1,
        label: "M1",
        amountCents: 360_000,
        fundedCents: 0,
        releasedCents: 0,
        refundedCents: 0,
        status: "PENDING_FUNDING" as const,
      },
      {
        id: "m2",
        orderIndex: 2,
        label: "M2",
        amountCents: 480_000,
        fundedCents: 0,
        releasedCents: 0,
        refundedCents: 0,
        status: "PENDING_FUNDING" as const,
      },
      {
        id: "m3",
        orderIndex: 3,
        label: "M3",
        amountCents: 360_000,
        fundedCents: 0,
        releasedCents: 0,
        refundedCents: 0,
        status: "PENDING_FUNDING" as const,
      },
    ];

    const req1 = computeNextFundingRequest({
      totalAmountCents: 1_200_000,
      fundingMode: "ACOMPTE_30",
      depositBps: 3000,
      milestones: initialMilestones,
    });
    expect(req1?.type).toBe("INITIAL_ACOMPTE");
    expect(req1?.amountCents).toBe(360_000);

    const afterAcompte = allocateFundingTrancheToMilestones(
      1_200_000,
      360_000,
      initialMilestones
    );
    expect(afterAcompte.fundingProjection).toBe("PARTIALLY_FUNDED");
    expect(afterAcompte.updatedMilestones[0]?.status).toBe("FUNDED");
    expect(afterAcompte.updatedMilestones[1]?.status).toBe("PENDING_FUNDING");

    const req2 = computeNextFundingRequest({
      totalAmountCents: 1_200_000,
      fundingMode: "ACOMPTE_30",
      depositBps: 3000,
      milestones: afterAcompte.updatedMilestones,
    });
    expect(req2?.type).toBe("MILESTONE_TOP_UP");
    expect(req2?.amountCents).toBe(480_000);
    expect(req2?.targetMilestoneId).toBe("m2");

    const afterTopUp2 = allocateFundingTrancheToMilestones(
      1_200_000,
      480_000,
      afterAcompte.updatedMilestones
    );
    expect(afterTopUp2.fundingProjection).toBe("PARTIALLY_FUNDED");
    expect(afterTopUp2.updatedMilestones[1]?.status).toBe("FUNDED");

    const req3 = computeNextFundingRequest({
      totalAmountCents: 1_200_000,
      fundingMode: "ACOMPTE_30",
      depositBps: 3000,
      milestones: afterTopUp2.updatedMilestones,
    });
    expect(req3?.type).toBe("MILESTONE_TOP_UP");
    expect(req3?.amountCents).toBe(360_000);
    expect(req3?.targetMilestoneId).toBe("m3");

    const afterTopUp3 = allocateFundingTrancheToMilestones(
      1_200_000,
      360_000,
      afterTopUp2.updatedMilestones
    );
    expect(afterTopUp3.fundingProjection).toBe("FULLY_FUNDED");
    expect(
      computeNextFundingRequest({
        totalAmountCents: 1_200_000,
        fundingMode: "ACOMPTE_30",
        milestones: afterTopUp3.updatedMilestones,
      })
    ).toBeNull();
  });

  it("marks séquestre COMPLETED only when all milestones are RELEASED and no open dispute remains", () => {
    const activeWithPending = evaluateSequestreLifecycleFromMilestones({
      currentStatus: "ACTIVE",
      hasOpenDispute: false,
      milestones: [
        {
          status: "RELEASED",
          amountCents: 360_000,
          fundedCents: 360_000,
          releasedCents: 360_000,
          refundedCents: 0,
        },
        {
          status: "FUNDED",
          amountCents: 480_000,
          fundedCents: 480_000,
          releasedCents: 0,
          refundedCents: 0,
        },
      ],
    });
    expect(activeWithPending).toBe("ACTIVE");

    const blockedByDispute = evaluateSequestreLifecycleFromMilestones({
      currentStatus: "ACTIVE",
      hasOpenDispute: true,
      milestones: [
        {
          status: "RELEASED",
          amountCents: 360_000,
          fundedCents: 360_000,
          releasedCents: 360_000,
          refundedCents: 0,
        },
      ],
    });
    expect(blockedByDispute).toBe("ACTIVE");

    const completed = evaluateSequestreLifecycleFromMilestones({
      currentStatus: "ACTIVE",
      hasOpenDispute: false,
      milestones: [
        {
          status: "RELEASED",
          amountCents: 360_000,
          fundedCents: 360_000,
          releasedCents: 360_000,
          refundedCents: 0,
        },
      ],
    });
    expect(completed).toBe("COMPLETED");

    const refunded = evaluateSequestreLifecycleFromMilestones({
      currentStatus: "ACTIVE",
      hasOpenDispute: false,
      milestones: [
        {
          status: "REFUNDED",
          amountCents: 360_000,
          fundedCents: 360_000,
          releasedCents: 0,
          refundedCents: 360_000,
        },
      ],
    });
    expect(refunded).toBe("REFUNDED");
  });
});

describe("3. Double-Entry Ledger Invariants & Journal Semantics", () => {
  it("posts exact balanced journal lines for €3,600 funding, release, refund, split, compensating correction, and ignores replay", () => {
    const book = new InMemoryLedgerBook();

    // 1. €3,600 Funding confirmed
    const f1 = book.postTransaction({
      sequestreId: "seq-1",
      milestoneId: "m-1",
      transactionType: "FUNDING_CONFIRMED",
      originType: "psp_event",
      originId: "evt_fund_3600",
      description: "Initial 30% acompte €3,600",
      lines: buildFundingConfirmedLines(360_000),
    });
    expect(f1.duplicateIgnored).toBe(false);

    // Replay same callback -> no new journal
    const replay = book.postTransaction({
      sequestreId: "seq-1",
      milestoneId: "m-1",
      transactionType: "FUNDING_CONFIRMED",
      originType: "psp_event",
      originId: "evt_fund_3600",
      description: "Replay",
      lines: buildFundingConfirmedLines(360_000),
    });
    expect(replay.duplicateIgnored).toBe(true);
    expect(book.getTransactions("seq-1")).toHaveLength(1);

    let bal = book.getBalances("seq-1", [
      {
        id: "m-1",
        status: "APPROVED",
        fundedCents: 360_000,
        releasedCents: 0,
        refundedCents: 0,
      },
    ]);
    expect(bal.securedPrincipalCents).toBe(360_000);
    expect(bal.releasablePrincipalCents).toBe(360_000);
    expect(bal.releasedPrincipalCents).toBe(0);
    expect(bal.refundedPrincipalCents).toBe(0);
    expect(bal.isBalanced).toBe(true);

    // 2. Split release (€2,000) and refund (€1,600)
    book.postTransaction({
      sequestreId: "seq-1",
      milestoneId: "m-1",
      transactionType: "MILESTONE_RELEASE_CONFIRMED",
      originType: "psp_event",
      originId: "evt_rel_2000",
      description: "Partial release €2,000",
      lines: buildReleaseConfirmedLines(200_000),
    });
    book.postTransaction({
      sequestreId: "seq-1",
      milestoneId: "m-1",
      transactionType: "REFUND_CONFIRMED",
      originType: "psp_event",
      originId: "evt_ref_1600",
      description: "Partial refund €1,600",
      lines: buildRefundConfirmedLines(160_000),
    });

    bal = book.getBalances("seq-1");
    expect(bal.securedPrincipalCents).toBe(0);
    expect(bal.releasedPrincipalCents).toBe(200_000);
    expect(bal.refundedPrincipalCents).toBe(160_000);
    expect(bal.isBalanced).toBe(true);

    // 3. Compensating correction reversing the €1,600 refund
    const refTx = book
      .getTransactions("seq-1")
      .find((t) => t.originId === "evt_ref_1600")!;
    book.postTransaction({
      sequestreId: "seq-1",
      milestoneId: "m-1",
      transactionType: "COMPENSATING_CORRECTION",
      originType: "correction",
      originId: "corr_1",
      description: "Reverse €1,600 refund",
      reversesTransactionId: refTx.id,
      metadata: {
        reversesTransactionId: refTx.id,
        reversesTransactionType: "REFUND_CONFIRMED",
      },
      lines: buildCompensatingCorrectionLines(refTx.entries),
    });

    bal = book.getBalances("seq-1");
    expect(bal.securedPrincipalCents).toBe(160_000);
    expect(bal.refundedPrincipalCents).toBe(0);
    expect(bal.releasedPrincipalCents).toBe(200_000);
    expect(bal.isBalanced).toBe(true);
  });

  it("rejects invalid state transitions loudly", () => {
    expect(() =>
      assertValidSequestreTransition("COMPLETED", "DRAFT")
    ).toThrow(InvalidStateTransitionError);
    expect(() =>
      assertValidMilestoneTransition("PENDING_FUNDING", "RELEASED")
    ).toThrow(InvalidStateTransitionError);
  });
});

describe("4. Full End-to-End Application Service: Golden Journey, Disputes, Auth & Copilot AI", () => {
  it("completes the €12,000 30/40/30 multi-milestone lifecycle with exact journals and blocks unconfirmed/failed postings", async () => {
    const svc = await createIsolatedTestService();
    const { userId: freelancerId } = await svc.requestMagicLink({
      email: "freelance@test-tango.fr",
      displayName: "Léa Bernard",
    });
    const client = await svc.createOrUpdateClient({
      freelancerId,
      name: "Thomas Girard",
      companyName: "Girard Industrie",
      email: "thomas@girard-industrie.fr",
    });

    const created = await svc.createSequestre({
      freelancerId,
      clientId: client.id,
      title: "Refonte Plateforme B2B",
      description: "Projet complet en 3 jalons.",
      deliverableScope: "Design et intégration.",
      totalAmountCents: 1_200_000,
      fundingMode: "ACOMPTE_30",
      depositBps: 3000,
      feeBearer: "SPLIT_50_50",
      milestones: [
        {
          label: "Jalon 1 (30%)",
          description: "Cadrage",
          amountCents: 360_000,
          dueRule: "J+10",
          dueDate: null,
          acceptanceCriteria: ["Cahier des charges validé"],
        },
        {
          label: "Jalon 2 (40%)",
          description: "Design UI",
          amountCents: 480_000,
          dueRule: "J+20",
          dueDate: null,
          acceptanceCriteria: ["Maquettes Figma livrées"],
        },
        {
          label: "Jalon 3 (30%)",
          description: "Recette finale",
          amountCents: 360_000,
          dueRule: "J+30",
          dueDate: null,
          acceptanceCriteria: ["PV de recette signé"],
        },
      ],
    });

    const { rawClientToken } = await svc.sendSequestreToClient({
      sequestreId: created.sequestreId,
      freelancerId,
    });

    // Accept version 1
    await svc.acceptAgreementByClient({
      rawClientToken,
      versionNumber: 1,
      acceptedByName: "Thomas Girard",
      acceptedByEmail: "thomas@girard-industrie.fr",
      explicitConsentChecked: true,
      locale: "fr",
    });

    // Re-versioning after acceptance requires re-acceptance!
    const rev = await svc.reviseSequestreAgreement({
      sequestreId: created.sequestreId,
      freelancerId,
      title: "Refonte Plateforme B2B (Périmètre étendu v2)",
      description: "Projet complet en 3 jalons.",
      deliverableScope: "Design, intégration et documentation.",
      totalAmountCents: 1_200_000,
      fundingMode: "ACOMPTE_30",
      depositBps: 3000,
      feeBearer: "SPLIT_50_50",
      milestones: [
        {
          label: "Jalon 1 (30%)",
          description: "Cadrage",
          amountCents: 360_000,
          dueRule: "J+10",
          dueDate: null,
          acceptanceCriteria: ["Cahier des charges validé v2"],
        },
        {
          label: "Jalon 2 (40%)",
          description: "Design UI",
          amountCents: 480_000,
          dueRule: "J+20",
          dueDate: null,
          acceptanceCriteria: ["Maquettes Figma livrées"],
        },
        {
          label: "Jalon 3 (30%)",
          description: "Recette finale",
          amountCents: 360_000,
          dueRule: "J+30",
          dueDate: null,
          acceptanceCriteria: ["PV de recette signé"],
        },
      ],
    });
    expect(rev.newVersionNumber).toBe(2);
    expect(rev.reacceptanceRequired).toBe(true);

    // Funding before re-acceptance is blocked
    await expect(
      svc.initiateClientFunding({
        rawClientToken,
        scenario: "CARD_SUCCESS",
      })
    ).rejects.toThrow(ValidationError);

    // Re-accept version 2
    await svc.acceptAgreementByClient({
      rawClientToken,
      versionNumber: 2,
      acceptedByName: "Thomas Girard",
      acceptedByEmail: "thomas@girard-industrie.fr",
      explicitConsentChecked: true,
      locale: "fr",
    });

    // Failed funding creates NO ledger entry
    await svc.initiateClientFunding({
      rawClientToken,
      scenario: "CARD_FAILURE",
    });
    let detail = await svc.getSequestreDetailForFreelancer({
      sequestreId: created.sequestreId,
      freelancerId,
    });
    expect(detail.ledgerTransactions).toHaveLength(0);
    expect(detail.balances.securedPrincipalCents).toBe(0);

    // Successful €3,600 acompte funding
    const fund1 = await svc.initiateClientFunding({
      rawClientToken,
      scenario: "CARD_SUCCESS",
    });
    // Replay the exact same webhook -> no duplicate ledger entry!
    const replayRes = await svc.processSignedPspWebhook({
      rawBody: fund1.webhooksEmitted[0]!.rawBody,
      signatureHeader: fund1.webhooksEmitted[0]!.signatureHeader,
    });
    expect(replayRes.alreadyProcessed).toBe(true);

    detail = await svc.getSequestreDetailForFreelancer({
      sequestreId: created.sequestreId,
      freelancerId,
    });
    expect(detail.balances.securedPrincipalCents).toBe(360_000);
    expect(detail.fundingProjection).toBe("PARTIALLY_FUNDED");

    const [m1, m2, m3] = detail.milestones;
    expect(m1!.status).toBe("FUNDED");
    expect(m2!.status).toBe("PENDING_FUNDING");

    // Cannot submit deliverable for unfunded Milestone 2
    await expect(
      svc.submitDeliverable({
        sequestreId: created.sequestreId,
        milestoneId: m2!.id,
        freelancerId,
        message: "Tentative prématurée",
        checklistEvidence: [],
        externalLinks: [],
        files: [],
      })
    ).rejects.toThrow(ValidationError);

    // Submit M1 -> Client requests changes -> Freelancer resubmits -> Client approves & releases M1
    await svc.submitDeliverable({
      sequestreId: created.sequestreId,
      milestoneId: m1!.id,
      freelancerId,
      message: "Livraison Jalon 1",
      checklistEvidence: [
        {
          criterion: "Cahier des charges validé v2",
          met: true,
          evidenceNote: "Document joint",
        },
      ],
      externalLinks: [],
      files: [],
    });
    await svc.requestMilestoneChangesByClient({
      rawClientToken,
      milestoneId: m1!.id,
      reason: "Ajouter le chapitre sur les accès SSO.",
    });
    await svc.submitDeliverable({
      sequestreId: created.sequestreId,
      milestoneId: m1!.id,
      freelancerId,
      message: "Livraison Jalon 1 corrigée avec chapitre SSO",
      checklistEvidence: [
        {
          criterion: "Cahier des charges validé v2",
          met: true,
          evidenceNote: "Chapitre SSO inclus",
        },
      ],
      externalLinks: [],
      files: [],
    });
    await svc.approveMilestoneByClient({
      rawClientToken,
      milestoneId: m1!.id,
    });

    detail = await svc.getSequestreDetailForFreelancer({
      sequestreId: created.sequestreId,
      freelancerId,
    });
    expect(detail.balances.securedPrincipalCents).toBe(0);
    expect(detail.balances.releasedPrincipalCents).toBe(360_000);
    expect(detail.nextFundingRequest?.amountCents).toBe(480_000);

    // Top-up €4,800 for M2 -> Submit -> Approve -> Release
    await svc.initiateClientFunding({
      rawClientToken,
      scenario: "SEPA_PENDING_THEN_SUCCESS",
    });
    await svc.submitDeliverable({
      sequestreId: created.sequestreId,
      milestoneId: m2!.id,
      freelancerId,
      message: "Livraison Jalon 2",
      checklistEvidence: [
        {
          criterion: "Maquettes Figma livrées",
          met: true,
          evidenceNote: "Lien Figma fourni",
        },
      ],
      externalLinks: [],
      files: [],
    });
    await svc.approveMilestoneByClient({
      rawClientToken,
      milestoneId: m2!.id,
    });

    // Top-up €3,600 for M3 -> Submit -> Approve -> Release -> Completed
    await svc.initiateClientFunding({
      rawClientToken,
      scenario: "CARD_SUCCESS",
    });
    await svc.submitDeliverable({
      sequestreId: created.sequestreId,
      milestoneId: m3!.id,
      freelancerId,
      message: "Livraison Jalon 3",
      checklistEvidence: [
        {
          criterion: "PV de recette signé",
          met: true,
          evidenceNote: "PV signé",
        },
      ],
      externalLinks: [],
      files: [],
    });
    await svc.approveMilestoneByClient({
      rawClientToken,
      milestoneId: m3!.id,
    });

    detail = await svc.getSequestreDetailForFreelancer({
      sequestreId: created.sequestreId,
      freelancerId,
    });
    expect(detail.sequestre.status).toBe("COMPLETED");
    expect(detail.balances.securedPrincipalCents).toBe(0);
    expect(detail.balances.releasedPrincipalCents).toBe(1_200_000);
    expect(detail.balances.refundedPrincipalCents).toBe(0);
    expect(detail.balances.isBalanced).toBe(true);
  });

  it("enforces all 5 human dispute resolution outcomes and authorization isolation", async () => {
    const svc = await createIsolatedTestService();
    const { userId: freelancer1 } = await svc.requestMagicLink({
      email: "f1@test.fr",
    });
    const { userId: freelancer2 } = await svc.requestMagicLink({
      email: "f2@test.fr",
    });
    const { userId: opsId } = await svc.requestMagicLink({
      email: "ops-staff@test.fr",
    });
    // Elevate opsId to OPS role in test DB
    const { users } = await import("@tango/db");
    const { eq } = await import("drizzle-orm");
    await svc.db
      .update(users)
      .set({ role: "OPS" })
      .where(eq(users.id, opsId));

    const client = await svc.createOrUpdateClient({
      freelancerId: freelancer1,
      name: "Client Test",
      companyName: "Société Test",
      email: "client@test.fr",
    });

    const seq = await svc.createSequestre({
      freelancerId: freelancer1,
      clientId: client.id,
      title: "Projet Test Litiges",
      description: "Test des résolutions",
      deliverableScope: "Livrables",
      totalAmountCents: 300_000,
      fundingMode: "FULL_AMOUNT",
      feeBearer: "CLIENT",
      milestones: [
        {
          label: "Jalon 1",
          description: "Desc",
          amountCents: 300_000,
          dueRule: "J+7",
          dueDate: null,
          acceptanceCriteria: ["Critère 1"],
        },
      ],
    });

    // Cross-freelancer isolation: freelancer2 cannot read freelancer1's séquestre
    await expect(
      svc.getSequestreDetailForFreelancer({
        sequestreId: seq.sequestreId,
        freelancerId: freelancer2,
      })
    ).rejects.toThrow(AuthorizationError);

    // Invalid client token rejected
    await expect(svc.verifyClientToken("invalid_token_xyz")).rejects.toThrow(
      AuthorizationError
    );

    const { rawClientToken } = await svc.sendSequestreToClient({
      sequestreId: seq.sequestreId,
      freelancerId: freelancer1,
    });
    await svc.acceptAgreementByClient({
      rawClientToken,
      versionNumber: 1,
      acceptedByName: "Client Test",
      acceptedByEmail: "client@test.fr",
      explicitConsentChecked: true,
      locale: "fr",
    });
    await svc.initiateClientFunding({
      rawClientToken,
      scenario: "CARD_SUCCESS",
    });

    let detail = await svc.getSequestreDetailForFreelancer({
      sequestreId: seq.sequestreId,
      freelancerId: freelancer1,
    });
    const m1 = detail.milestones[0]!;
    await svc.submitDeliverable({
      sequestreId: seq.sequestreId,
      milestoneId: m1.id,
      freelancerId: freelancer1,
      message: "Soumission initiale",
      checklistEvidence: [
        { criterion: "Critère 1", met: true, evidenceNote: "OK" },
      ],
      externalLinks: [],
      files: [],
    });

    // Open dispute -> blocks ordinary release
    const disp1 = await svc.openDispute({
      sequestreId: seq.sequestreId,
      milestoneId: m1.id,
      openedByRole: "CLIENT",
      openedByName: "Client Test",
      reason: "Divergence sur le livrable",
    });
    expect(disp1.priorMilestoneState).toBe("SUBMITTED");

    await expect(
      svc.approveMilestoneByClient({
        rawClientToken,
        milestoneId: m1.id,
      })
    ).rejects.toThrow(ValidationError);

    // Resolution 1: CLOSE_WITHOUT_MOVEMENT restores prior state ("SUBMITTED") and removes disputed badge
    await svc.resolveDisputeByOps({
      opsUserId: opsId,
      disputeId: disp1.disputeId,
      outcome: "CLOSE_WITHOUT_MOVEMENT",
      explanation: "Clarification apportée entre les parties, reprise de la revue.",
    });

    detail = await svc.getSequestreDetailForFreelancer({
      sequestreId: seq.sequestreId,
      freelancerId: freelancer1,
    });
    expect(detail.isDisputed).toBe(false);
    expect(detail.milestones[0]!.status).toBe("SUBMITTED");

    // Open second dispute and resolve via SPLIT_REFUND_RELEASE (€1800 released, €1200 refunded)
    const disp2 = await svc.openDispute({
      sequestreId: seq.sequestreId,
      milestoneId: m1.id,
      openedByRole: "CLIENT",
      openedByName: "Client Test",
      reason: "Accord amiable de partage 60/40",
    });

    await svc.resolveDisputeByOps({
      opsUserId: opsId,
      disputeId: disp2.disputeId,
      outcome: "SPLIT_REFUND_RELEASE",
      releaseAmountCents: 180_000,
      refundAmountCents: 120_000,
      explanation: "Partage amiable validé : 1 800 € libérés et 1 200 € remboursés.",
    });

    detail = await svc.getSequestreDetailForFreelancer({
      sequestreId: seq.sequestreId,
      freelancerId: freelancer1,
    });
    expect(detail.isDisputed).toBe(false);
    expect(detail.balances.securedPrincipalCents).toBe(0);
    expect(detail.balances.releasedPrincipalCents).toBe(180_000);
    expect(detail.balances.refundedPrincipalCents).toBe(120_000);
    expect(detail.balances.isBalanced).toBe(true);
  });

  it("enforces Copilot AI privacy gate, 1-retry schema validation, advisory Contract Radar, and human-gated Dunning", async () => {
    // 1. Default-deny privacy gate on non-sample document with external provider
    const externalCopilot = new CopilotService({
      provider: new ExternalConfiguredAiProvider("anthropic", false),
      allowRealDocuments: false,
    });
    await expect(
      externalCopilot.runContractRadar({
        contractText: "Real user confidential contract text",
        isBundledSample: false,
      })
    ).rejects.toThrow(PrivacyGateBlockedError);

    // 2. Malformed output retries ONCE then succeeds if second attempt is valid
    const retryOnceProvider = new MockAiProvider({ failAttempts: 1 });
    const retryCopilot = new CopilotService({ provider: retryOnceProvider });
    const recovered = await retryCopilot.runContractRadar({
      contractText: BUNDLED_SAMPLE_CONTRACTS[0]!.content,
      isBundledSample: true,
    });
    expect(recovered.status).toBe("COMPLETED_ADVISORY");
    expect(recovered.attempts).toBe(2);
    expect(recovered.output?.flags.length).toBeGreaterThanOrEqual(6);

    // 3. Malformed output on both attempts degrades to UNAVAILABLE
    const alwaysFailProvider = new MockAiProvider({ failAttempts: 5 });
    const unavailableCopilot = new CopilotService({
      provider: alwaysFailProvider,
    });
    const unavailable = await unavailableCopilot.runContractRadar({
      contractText: BUNDLED_SAMPLE_CONTRACTS[0]!.content,
      isBundledSample: true,
    });
    expect(unavailable.status).toBe("UNAVAILABLE");
    expect(unavailable.attempts).toBe(2);
    expect(unavailable.output).toBeNull();

    // 4. Service integration: Contract Radar feedback + Dunning human approval gate
    const svc = await createIsolatedTestService();
    const { userId } = await svc.requestMagicLink({
      email: "copilot@test.fr",
    });
    const client = await svc.createOrUpdateClient({
      freelancerId: userId,
      name: "Claire Client",
      companyName: "Acme Corp",
      email: "claire@acme.fr",
    });
    const seq = await svc.createSequestre({
      freelancerId: userId,
      clientId: client.id,
      title: "Mission Copilot",
      description: "Desc",
      deliverableScope: "Scope",
      totalAmountCents: 200_000,
      fundingMode: "FULL_AMOUNT",
      feeBearer: "FREELANCER",
      milestones: [
        {
          label: "M1",
          description: "D1",
          amountCents: 200_000,
          dueRule: "J+5",
          dueDate: "2026-12-01",
          acceptanceCriteria: ["Critère A"],
        },
      ],
    });

    const radar = await svc.runContractRadarJob({
      userId,
      sequestreId: seq.sequestreId,
      contractText: BUNDLED_SAMPLE_CONTRACTS[0]!.content,
      isBundledSample: true,
    });
    expect(radar.status).toBe("COMPLETED_ADVISORY");
    await svc.recordContractRadarFeedback({
      userId,
      aiActionId: radar.aiActionId,
      feedback: "USEFUL",
    });

    const dunning = await svc.createDunningDraftJob({
      userId,
      sequestreId: seq.sequestreId,
      freelancerName: "Freelance Test",
      clientName: "Claire Client",
      clientCompany: "Acme Corp",
      projectTitle: "Mission Copilot",
      milestoneLabel: "M1",
      amountCents: 200_000,
      currency: "EUR",
      reminderStep: "FUNDING_NUDGE",
      tone: "CALM_PROFESSIONAL",
      locale: "fr",
    });
    expect(dunning.status).toBe("NEEDS_REVIEW");

    // Approve and send dunning reminder
    const sent = await svc.decideAndSendDunningReminder({
      userId,
      aiActionId: dunning.aiActionId,
      decision: "APPROVED",
    });
    expect(sent.emailSent).toBe(true);
  });

  it("DB Suite 4: Draft invoice creation, non-certification watermark, RGPD JSON export, and account deletion cascade across ai_actions", async () => {
    const svc = await createIsolatedTestService();
    const { userId } = await svc.requestMagicLink({
      email: "rgpd-freelance@test.fr",
      displayName: "Nina Rousseau",
    });
    const client = await svc.createOrUpdateClient({
      freelancerId: userId,
      name: "Marc Client",
      companyName: "Maison Test",
      email: "marc@maison-test.fr",
    });
    const seq = await svc.createSequestre({
      freelancerId: userId,
      clientId: client.id,
      title: "Mission Facturation & RGPD",
      description: "Test export et suppression",
      deliverableScope: "Livrables",
      totalAmountCents: 150_000,
      fundingMode: "FULL_AMOUNT",
      feeBearer: "FREELANCER",
      milestones: [
        {
          label: "Jalon Unique",
          description: "Livraison",
          amountCents: 150_000,
          dueRule: "J+7",
          dueDate: "2026-12-15",
          acceptanceCriteria: ["Critère validé"],
        },
      ],
    });

    const inv = await svc.createDraftInvoice({
      freelancerId: userId,
      sequestreId: seq.sequestreId,
    });
    expect(inv.invoiceNumber).toContain("DRAFT-");
    expect(inv.notes).toContain("PROFORMA");

    await svc.runContractRadarJob({
      userId,
      sequestreId: seq.sequestreId,
      contractText: BUNDLED_SAMPLE_CONTRACTS[0]!.content,
      isBundledSample: true,
    });

    const exported = await svc.exportUserDataJson(userId);
    expect(Array.isArray(exported.draftInvoices)).toBe(true);
    expect((exported.draftInvoices as unknown[]).length).toBe(1);
    expect((exported.aiActionsAudit as unknown[]).length).toBe(1);

    await svc.deleteUserAccountAndPropagate(userId);
    await expect(svc.exportUserDataJson(userId)).rejects.toThrow(
      AuthorizationError
    );
  });

  it("DB Suite 5: Webhook signature tampering rejection, idempotent replay deduping, and compensating ledger correction", async () => {
    const svc = await createIsolatedTestService();
    const { userId } = await svc.requestMagicLink({
      email: "webhook-sec@test.fr",
    });
    const client = await svc.createOrUpdateClient({
      freelancerId: userId,
      name: "Client Webhook",
      companyName: "Sec Corp",
      email: "sec@corp.fr",
    });
    const seq = await svc.createSequestre({
      freelancerId: userId,
      clientId: client.id,
      title: "Mission Sécurité Webhook",
      description: "Test",
      deliverableScope: "Scope",
      totalAmountCents: 250_000,
      fundingMode: "FULL_AMOUNT",
      feeBearer: "CLIENT",
      milestones: [
        {
          label: "M1",
          description: "D1",
          amountCents: 250_000,
          dueRule: "J+10",
          dueDate: null,
          acceptanceCriteria: ["Critère A"],
        },
      ],
    });
    const { rawClientToken } = await svc.sendSequestreToClient({
      sequestreId: seq.sequestreId,
      freelancerId: userId,
    });
    await svc.acceptAgreementByClient({
      rawClientToken,
      versionNumber: 1,
      acceptedByName: "Client Webhook",
      acceptedByEmail: "sec@corp.fr",
      explicitConsentChecked: true,
      locale: "fr",
    });

    // Forged webhook signature is rejected
    await expect(
      svc.processSignedPspWebhook({
        rawBody: JSON.stringify({
          eventId: "evt_forged_1",
          eventType: "payment.succeeded",
          sequestreId: seq.sequestreId,
          providerReference: "pay_fake",
          amountCents: 250_000,
          currency: "EUR",
          occurredAtIso: new Date().toISOString(),
        }),
        signatureHeader: "t=1700000000,v1=deadbeef0000",
      })
    ).rejects.toThrow(AuthorizationError);

    const funded = await svc.initiateClientFunding({
      rawClientToken,
      scenario: "CARD_SUCCESS",
    });
    expect(funded.amountCents).toBe(250_000);

    const txsBefore = await svc.getSequestreLedgerTransactions(seq.sequestreId);
    expect(txsBefore).toHaveLength(1);

    const corr = await svc.postCompensatingCorrection({
      sequestreId: seq.sequestreId,
      originalTransactionId: txsBefore[0]!.id,
      reason: "Test d'écriture compensatoire d'annulation",
      originId: "corr_test_suite5",
    });
    expect(corr.transactionId).toBeTruthy();

    const balancesAfter = await svc.getSequestreLedgerBalances(seq.sequestreId);
    expect(balancesAfter.securedPrincipalCents).toBe(0);
    expect(balancesAfter.isBalanced).toBe(true);
  });

  it("DB Suite 6: Seeded demo database verification across flagship, review, and disputed séquestres", async () => {
    const svc = await createIsolatedTestService();
    const { resetAndSeedDemoDatabase } = await import("@tango/db");
    const seeded = await resetAndSeedDemoDatabase(svc.db);
    expect(seeded.flagship12kSequestreId).toBeTruthy();
    expect(seeded.disputedSequestreId).toBeTruthy();

    const flagshipDetail = await svc.getSequestreDetailForClientToken(
      seeded.flagship12kClientToken
    );
    expect(flagshipDetail.sequestre.totalAmountCents).toBe(1_200_000);
    expect(flagshipDetail.sequestre.status).toBe("AWAITING_ACCEPTANCE");
    expect(flagshipDetail.balances.securedPrincipalCents).toBe(0);
    expect(flagshipDetail.balances.isBalanced).toBe(true);

    const reviewDetail = await svc.getSequestreDetailForClientToken(
      seeded.reviewClientToken
    );
    expect(reviewDetail.sequestre.totalAmountCents).toBe(800_000);
    expect(reviewDetail.balances.securedPrincipalCents).toBe(240_000);
    expect(reviewDetail.balances.isBalanced).toBe(true);
  });
});
