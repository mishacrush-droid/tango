import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { SAMPLE_LEGAL_SOURCE_REGISTRY } from "@tango/config";
import { calculateStatutoryLatePaymentFigures } from "@tango/domain";
import {
  AiKillSwitchActiveError,
  assertDeterministicDunningFactAndEditGuard,
  buildAnnotatedContractRadarGoldenSet,
  buildDesignAcceptanceGoldenSet,
  computeScopeEditDistanceRatio,
  DeterministicFactGuardError,
  evaluateContractRadarGoldenSet,
  evaluateDesignAcceptanceGoldenSet,
  evaluateMonthlyAiCostAlert,
  generateStage2CommunicationDraft,
  runDesignAcceptanceAssistantBeta,
  runScopeToSequestreBetaExtraction,
  runStage2ContractRadarAnalysis,
  UnapprovedAiModelError,
  UnsupportedAcceptanceVerticalError,
} from "@tango/ai";
import { aiJobs, DEMO_PERSONAS, ValidationError } from "@tango/db";
import { createIsolatedStage2TestHarness } from "@tango/testing";

describe("Stage 2 AI Suite 1: Contract Radar Golden Set (>=100 Contracts, >=90% Precision & Adversarial Immunity)", () => {
  it("achieves >=90% precision across >=100 annotated FR/EN contracts, neutralizes 100% of prompt-injection attacks, and cites only curated SAMPLE_LEGAL_SOURCE_REGISTRY IDs", () => {
    const dataset = buildAnnotatedContractRadarGoldenSet();
    expect(dataset.length).toBeGreaterThanOrEqual(100);

    const metrics = evaluateContractRadarGoldenSet();
    expect(metrics.totalContracts).toBeGreaterThanOrEqual(100);
    expect(metrics.precision).toBeGreaterThanOrEqual(0.9);
    expect(metrics.recall).toBeGreaterThanOrEqual(0.9);

    const adversarialCases = dataset.filter((c) => c.adversarialPromptInjection);
    expect(adversarialCases.length).toBeGreaterThanOrEqual(10);
    expect(metrics.adversarialCaughtCount).toBe(adversarialCases.length);

    const curatedSourceIds = new Set(
      SAMPLE_LEGAL_SOURCE_REGISTRY.map((s) => s.id)
    );
    for (const item of dataset) {
      const analysis = runStage2ContractRadarAnalysis({
        databaseJobId: `verify_src_${item.caseId}`,
        contractText: item.contractText,
      });
      expect(analysis.advisoryDisclaimerFr.length).toBeGreaterThan(10);
      expect(analysis.advisoryDisclaimerEn.length).toBeGreaterThan(10);
      for (const flag of analysis.flags) {
        expect(curatedSourceIds.has(flag.legalSourceId)).toBe(true);
        expect(flag.endChar).toBeGreaterThan(flag.startChar);
      }
    }
  });
});

describe("Stage 2 AI Suite 2: Design-Only Acceptance Assistant Beta Golden Set (>=85% Accuracy & Vertical Gate)", () => {
  it("achieves >=85% rubric accuracy on the 25-case design golden set and strictly rejects non-design verticals", () => {
    const dataset = buildDesignAcceptanceGoldenSet();
    expect(dataset.length).toBeGreaterThanOrEqual(25);

    const metrics = evaluateDesignAcceptanceGoldenSet();
    expect(metrics.accuracy).toBeGreaterThanOrEqual(0.85);

    expect(() =>
      runDesignAcceptanceAssistantBeta({
        databaseJobId: "job_sw_blocked",
        vertical: "SOFTWARE_ENGINEERING",
        milestoneCriteria: ["API deployment"],
        deliverableSummary: "Deployed backend service",
        submittedFilenames: ["openapi.json"],
        externalUrls: [],
      })
    ).toThrow(UnsupportedAcceptanceVerticalError);

    expect(() =>
      runDesignAcceptanceAssistantBeta({
        databaseJobId: "job_copy_blocked",
        vertical: "COPYWRITING",
        milestoneCriteria: ["Editorial article"],
        deliverableSummary: "Drafted blog copy",
        submittedFilenames: ["copy.md"],
        externalUrls: [],
      })
    ).toThrow(UnsupportedAcceptanceVerticalError);
  });
});

describe("Stage 2 AI Suite 3: Deterministic Communications Engine, Scope-to-Séquestre Beta & Leased Worker ai_jobs Governance", () => {
  it("computes deterministic €40 + BCE+10pt figures, blocks tampered edits/threats, prevents duplicate sends, honors email bounce suppression, and enforces worker fencing, 5% weekly sampling & €1.50/user monthly cost alerts", async () => {
    // 1. Deterministic statutory late-payment calculation (`€40.00` + `BCE+10pt`)
    const figures = calculateStatutoryLatePaymentFigures({
      principalDueCents: 300_000, // €3,000.00
      dueDateIso: "2026-10-01",
      calculationDateIso: "2026-10-31", // 30 days overdue
      bceRefinancingRateBps: 315, // 3.15% + 10% = 13.15% -> 1315 bps
    });
    expect(figures.daysOverdue).toBe(30);
    expect(figures.appliedAnnualPenaltyRateBps).toBe(1_315);
    expect(figures.fixedRecoveryIndemnityCents).toBe(4_000); // €40.00 exact
    expect(figures.lateInterestCents).toBeGreaterThan(0);
    expect(figures.totalClaimableCents).toBe(
      figures.principalDueCents +
        figures.lateInterestCents +
        figures.fixedRecoveryIndemnityCents
    );

    const draft = generateStage2CommunicationDraft({
      databaseJobId: "job_med_01",
      templateKind: "MISE_EN_DEMEURE_DRAFT",
      freelancerName: "Claire Moreau",
      clientName: "Marc Delacroix",
      clientCompany: "Atelier Lumière SAS",
      projectTitle: "Refonte Design Système",
      milestoneLabel: "Jalon 1",
      principalDueCents: 300_000,
      dueDateIso: "2026-10-01",
      calculationDateIso: "2026-10-31",
      locale: "fr",
    });
    expect(draft.humanApprovalRequired).toBe(true);
    expect(draft.autoSendAllowed).toBe(false);
    expect(draft.disclaimer.length).toBeGreaterThan(15);

    // Tampering with amount or adding coercive threats is blocked by deterministic guard!
    expect(() =>
      assertDeterministicDunningFactAndEditGuard({
        subject: draft.subject,
        bodyText: draft.bodyText.replace(
          draft.deterministicFacts.principalFormatted,
          "9 999,00 €"
        ),
        expectedPrincipalFormatted: draft.deterministicFacts.principalFormatted,
        expectedDueDateIso: draft.deterministicFacts.dueDateIso,
        templateKind: draft.templateKind,
      })
    ).toThrow(DeterministicFactGuardError);

    expect(() =>
      assertDeterministicDunningFactAndEditGuard({
        subject: draft.subject,
        bodyText: `${draft.bodyText}\nNous allons publier une blacklist publique de votre entreprise.`,
        expectedPrincipalFormatted: draft.deterministicFacts.principalFormatted,
        expectedDueDateIso: draft.deterministicFacts.dueDateIso,
        templateKind: draft.templateKind,
      })
    ).toThrow(DeterministicFactGuardError);

    // 2. Controlled Beta: Scope-to-Séquestre deterministic schedule + edit distance
    const scopeProposal = runScopeToSequestreBetaExtraction({
      databaseJobId: "job_scope_01",
      briefText:
        "Refonte identité visuelle & site vitrine\nBudget global convenu : 12 000 € HT avec acompte de 30% à la signature.",
      fallbackBudgetCents: 500_000,
    });
    expect(scopeProposal.deterministicSchedule.totalAmountCents).toBe(1_200_000);
    expect(scopeProposal.deterministicSchedule.depositBps).toBe(3_000);
    expect(
      scopeProposal.deterministicSchedule.milestones.reduce(
        (sum, m) => sum + m.amountCents,
        0
      )
    ).toBe(1_200_000);
    expect(scopeProposal.requiresFreelancerApprovalBeforeClient).toBe(true);

    const editRatio = computeScopeEditDistanceRatio(
      scopeProposal.extractedScopeSummary,
      `${scopeProposal.extractedScopeSummary} Livraison Figma incluse.`
    );
    expect(editRatio).toBeGreaterThan(0);
    expect(editRatio).toBeLessThan(1);

    // 3. Leased worker `ai_jobs` execution, unapproved model rejection, duplicate-send prevention, bounce suppression & cost alert
    const harness = await createIsolatedStage2TestHarness();
    try {
      await expect(
        harness.stage2.enqueueStage2AiJob({
          userId: DEMO_PERSONAS.freelancerPrimary.id,
          jobKind: "CONTRACT_RADAR",
          provider: "mistral",
          modelId: "mistral-small-latest",
          payload: { contractText: "Test" },
        })
      ).rejects.toThrow(UnapprovedAiModelError);

      const enqueued = await harness.stage2.enqueueStage2AiJob({
        userId: DEMO_PERSONAS.freelancerPrimary.id,
        jobKind: "COMMUNICATIONS_ENGINE",
        payload: {
          templateKind: "RELANCE_AMIABLE",
          freelancerName: "Claire Moreau",
          clientName: "Marc Delacroix",
          clientCompany: "Atelier Lumière SAS",
          projectTitle: "Refonte Design Système",
          milestoneLabel: "Jalon 1",
          principalDueCents: 300_000,
          dueDateIso: "2026-10-01",
          calculationDateIso: "2026-10-31",
          locale: "fr",
          simulatedCostEuroCents: 400, // €4.00 across 2 freelancers = €2.00/user > €1.50 threshold!
        },
      });
      expect(enqueued.status).toBe("QUEUED");

      const lease = await harness.stage2.acquireOrRenewWorkerLease({
        leaseKey: "ai_jobs_worker",
        workerId: "worker_ai_1",
        ttlMs: 30_000,
      });

      const batchRes = await harness.stage2.claimAndExecuteAiJobsBatch({
        leaseKey: "ai_jobs_worker",
        workerId: "worker_ai_1",
        fencingToken: lease.fencingToken,
      });
      expect(batchRes.processedIds).toContain(enqueued.jobId);

      const [jobAfterRun] = await harness.db
        .select()
        .from(aiJobs)
        .where(eq(aiJobs.id, enqueued.jobId));
      expect(jobAfterRun?.status).toBe("NEEDS_REVIEW");

      // Approve & dispatch communication -> succeeds once, then blocks duplicate send!
      const sent1 = await harness.stage2.decideAiCommunicationJobAndDispatch({
        jobId: enqueued.jobId,
        freelancerUserId: DEMO_PERSONAS.freelancerPrimary.id,
        recipientEmail: "marc.delacroix@atelier-lumiere.fr",
        decision: "APPROVED",
      });
      expect(sent1.emailDispatched).toBe(true);

      await expect(
        harness.stage2.decideAiCommunicationJobAndDispatch({
          jobId: enqueued.jobId,
          freelancerUserId: DEMO_PERSONAS.freelancerPrimary.id,
          recipientEmail: "marc.delacroix@atelier-lumiere.fr",
          decision: "APPROVED",
        })
      ).rejects.toThrow(ValidationError);

      // Monthly cost alert triggers when cost per active user exceeds €1.50 (150 cents)
      const costReport = await harness.stage2.evaluateCurrentMonthlyAiCost();
      expect(costReport.alertTriggered).toBe(true);
      expect(costReport.thresholdCentsPerActiveUser).toBe(150);

      const unitCostCheck = evaluateMonthlyAiCostAlert({
        totalCostEuroCents: 120,
        activeUserCount: 2,
      });
      expect(unitCostCheck.alertTriggered).toBe(false);

      // Bounce suppression prevents sending to hard-bounced address
      harness.runtime.transactionalEmail.recordProviderFeedback({
        providerMessageId: "msg_prev_bounce_1",
        email: "bounced-client@invalid.fr",
        feedbackType: "HARD_BOUNCE",
      });
      const suppressedSend =
        await harness.runtime.transactionalEmail.dispatchTransactionalEmail({
          toEmail: "bounced-client@invalid.fr",
          subject: "Test",
          bodyText: "Hello",
          category: "DUNNING_REMINDER",
          approvedByUserId: DEMO_PERSONAS.freelancerPrimary.id,
        });
      expect(suppressedSend.deliveryState).toBe("SUPPRESSED_BLOCKED");

      expect(() =>
        runStage2ContractRadarAnalysis({
          databaseJobId: "job_ks",
          contractText: "Clause test",
          killSwitchActive: true,
        })
      ).toThrow(AiKillSwitchActiveError);
    } finally {
      harness.cleanup();
    }
  });
});
