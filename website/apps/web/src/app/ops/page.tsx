import React from "react";
import { asc, desc } from "drizzle-orm";
import { STEP_UP_FRESHNESS_WINDOW_MS } from "@tango/domain";
import {
  CHART_OF_ACCOUNTS,
  CHART_V2_PRODUCTION_ACCOUNTS,
} from "@tango/ledger";
import {
  auditLogs,
  disputes,
  milestones,
  outboxEvents,
  payments,
  pspInstructions,
  sequestres,
  users,
  webhookInbox,
} from "@tango/db";
import { AppShell } from "../../components/AppShell";
import { OpsConsoleClient } from "../../components/OpsConsoleClient";
import {
  getInitializedService,
  getRawSessionToken,
  getStage2Service,
  requireOpsUser,
} from "../../lib/server";

export const dynamic = "force-dynamic";

export default async function OpsDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; reconStatus?: string }>;
}) {
  const user = await requireOpsUser();
  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const limit = 25;
  const offset = (page - 1) * limit;

  const service = await getInitializedService();
  const stage2 = await getStage2Service();
  const rawToken = await getRawSessionToken();
  const actorCtx = rawToken
    ? await stage2.resolveActorAuthContext({ rawSessionToken: rawToken })
    : null;

  const [
    userList,
    seqList,
    msList,
    payList,
    instList,
    dispList,
    whList,
    outboxList,
    auditList,
    stage2Queues,
  ] = await Promise.all([
    service.db.select().from(users).orderBy(desc(users.createdAt)),
    service.db.select().from(sequestres).orderBy(desc(sequestres.createdAt)),
    service.db.select().from(milestones).orderBy(asc(milestones.orderIndex)),
    service.db.select().from(payments).orderBy(desc(payments.createdAt)),
    service.db
      .select()
      .from(pspInstructions)
      .orderBy(desc(pspInstructions.createdAt)),
    service.db.select().from(disputes).orderBy(desc(disputes.createdAt)),
    service.db
      .select()
      .from(webhookInbox)
      .orderBy(desc(webhookInbox.createdAt)),
    service.db
      .select()
      .from(outboxEvents)
      .orderBy(desc(outboxEvents.createdAt)),
    service.db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)),
    stage2.getPaginatedStage2OpsQueues({
      limit,
      offset,
      reconciliationStatusFilter: params.reconStatus || undefined,
    }),
  ]);

  return (
    <AppShell
      user={{
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        businessName: user.businessName,
        role: user.role,
        kycStatus: user.kycStatus,
        locale: user.locale,
      }}
      currentPath="/ops"
    >
      <div className="space-y-6 min-w-0 max-w-full overflow-x-clip">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-2 border-b border-[#1F2440]/15 min-w-0">
          <div className="min-w-0">
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D] font-semibold break-words">
              Console Interne Staff Only · Opérations Stage 1 &amp; Fondation Commerciale Stage 2 ({stage2Queues.capabilities.releaseLevel})
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl mt-1 leading-[1.08] tracking-tight break-words">
              Opérations, Rapprochement, Autorité Financière &amp; Gouvernance IA
            </h1>
            <p className="text-sm text-[#6B7290] mt-1.5 max-w-4xl leading-relaxed break-words">
              Supervision RBAC multi-rôles, MFA Step-Up WebAuthn serveur (fenêtre de fraîcheur 10 min), double contrôle Maker/Checker, rapprochement indépendant des règlements, grand livre cible <span className="font-mono text-xs text-[#1F2440]">CHART_V2</span> et médiation humaine des litiges.
            </p>
          </div>
          <div className="font-mono text-xs text-[#6B7290] bg-white border border-[#1F2440]/20 px-3.5 py-2 rounded-sm max-w-full break-words">
            Opérateur connecté : <strong className="text-[#1F2440]">{user.displayName}</strong> ({user.email})
          </div>
        </div>

        <OpsConsoleClient
          data={{
            users: userList,
            sequestres: seqList,
            milestones: msList.map((m) => ({
              id: m.id,
              sequestreId: m.sequestreId,
              orderIndex: m.orderIndex,
              label: m.label,
              amountCents: m.amountCents,
              fundedCents: m.fundedCents,
              releasedCents: m.releasedCents,
              refundedCents: m.refundedCents,
              status: m.status,
            })),
            payments: payList,
            pspInstructions: instList,
            disputes: dispList,
            webhooks: whList,
            outbox: outboxList,
            audits: auditList,
            stage2: {
              actorContext: actorCtx,
              stepUpWindowMs: STEP_UP_FRESHNESS_WINDOW_MS,
              releaseLevel: stage2Queues.capabilities.releaseLevel,
              paymentsMode: stage2Queues.capabilities.paymentsMode,
              feeCollectionEnabled: stage2Queues.capabilities.feeCollectionEnabled,
              ledgerChartVersion: stage2.runtime.config.LEDGER_CHART_VERSION,
              stage1Accounts: Object.values(CHART_OF_ACCOUNTS).map((acc) => ({
                code: acc.code,
                nameFr: acc.nameFr,
                normalSide: acc.normalSide,
              })),
              chartV2Accounts: Object.values(CHART_V2_PRODUCTION_ACCOUNTS).map(
                (acc) => ({
                  code: acc.code,
                  nameFr: acc.nameFr,
                  normalSide: acc.normalSide,
                })
              ),
              makerCheckerThresholdCents: stage2Queues.makerCheckerThresholdCents,
              blockedDecisions: stage2Queues.capabilities.blockedDecisions,
              emergencyStopActive: stage2Queues.platformControls.emergencyStopActive,
              emergencyStopReason: stage2Queues.platformControls.emergencyStopReason,
              aiKillSwitchActive: stage2Queues.platformControls.aiKillSwitchActive,
              ledgerHealthy: stage2Queues.ledgerInvariantAudit.healthy,
              ledgerViolationCount: stage2Queues.ledgerInvariantAudit.violationCount,
              ledgerCheckedAtIso: stage2Queues.ledgerInvariantAudit.checkedAtIso,
              auditedSequestreCount:
                stage2Queues.ledgerInvariantAudit.auditedSequestreCount,
              kycQueue: stage2Queues.kycQueue.map((k) => ({
                id: k.id,
                userId: k.userId,
                providerAccountId: k.providerAccountId,
                status: k.status,
                canAcceptFunding: k.canAcceptFunding,
                canReceivePayout: k.canReceivePayout,
              })),
              intentsQueue: stage2Queues.intentsQueue.map((i) => ({
                id: i.id,
                sequestreId: i.sequestreId,
                rail: i.rail,
                amountCents: i.amountCents,
                status: i.status,
              })),
              attemptsQueue: stage2Queues.attemptsQueue.map((a) => ({
                id: a.id,
                sequestreId: a.sequestreId,
                attemptNumber: a.attemptNumber,
                providerReference: a.providerReference,
                dispatchStatus: a.dispatchStatus,
                failureClassification: a.failureClassification,
              })),
              unmatchedWebhooksCount: stage2Queues.unmatchedWebhooks.length,
              rejectedWebhooksCount: stage2Queues.rejectedWebhooks.length,
              rejectedWebhooks: stage2Queues.rejectedWebhooks.map((rw) => ({
                id: rw.id,
                claimedEventId: rw.claimedEventId,
                rejectionReason: rw.rejectionReason,
                createdAt: rw.createdAt,
              })),
              reconciliationRuns: stage2Queues.reconciliationRuns.map((r) => ({
                id: r.id,
                matchedCount: r.matchedCount,
                exceptionCount: r.exceptionCount,
                status: r.status,
                createdAt: r.createdAt,
              })),
              reconciliationExceptions: stage2Queues.reconciliationExceptions.map(
                (e) => ({
                  id: e.id,
                  sequestreId: e.sequestreId,
                  exceptionCode: e.exceptionCode,
                  providerReference: e.providerReference,
                  expectedAmountCents: e.expectedAmountCents,
                  actualAmountCents: e.actualAmountCents,
                  varianceCents: e.varianceCents,
                  severity: e.severity,
                  status: e.status,
                  ownerRole: e.ownerRole,
                  summary: e.summary,
                })
              ),
              makerCheckerQueue: stage2Queues.makerCheckerQueue.map((m) => ({
                id: m.id,
                actionType: m.actionType,
                targetEntityId: m.targetEntityId,
                amountCents: m.amountCents,
                makerUserId: m.makerUserId,
                makerReason: m.makerReason,
                status: m.status,
              })),
              quarantineObjects: stage2Queues.quarantineObjects.map((q) => ({
                storageKey: q.storageKey,
                originalFilename: q.originalFilename,
                quarantineStatus: q.quarantineStatus,
                scannerVerdict: q.scannerVerdict,
                legalHold: q.legalHold,
              })),
              aiGovernance: {
                costCentsPerActiveUser:
                  stage2Queues.aiGovernance.costSummary.costCentsPerActiveUser,
                thresholdCentsPerActiveUser:
                  stage2Queues.aiGovernance.costSummary.thresholdCentsPerActiveUser,
                alertTriggered:
                  stage2Queues.aiGovernance.costSummary.alertTriggered,
                totalJobs: stage2Queues.aiGovernance.jobs.length,
                sampledCount: stage2Queues.aiGovernance.sampledCount,
                jobs: stage2Queues.aiGovernance.jobs.map((j) => ({
                  id: j.id,
                  jobKind: j.jobKind,
                  model: j.model,
                  promptVersion: j.promptVersion,
                  status: j.status,
                  tokensIn: j.tokensIn,
                  tokensOut: j.tokensOut,
                  costEuroCents: j.costEuroCents,
                  sampledForWeeklyReview: j.sampledForWeeklyReview,
                  humanDecision: j.humanDecision,
                  createdAt: j.createdAt,
                })),
              },
              privilegedAuditCount: stage2Queues.privilegedAudits.length,
              privilegedAudits: stage2Queues.privilegedAudits.map((pa) => ({
                id: pa.id,
                actorUserId: pa.actorUserId,
                authStrength: pa.authStrength,
                actionKind: pa.actionKind,
                accessCategory: pa.accessCategory,
                justification: pa.justification,
                createdAt: pa.createdAt,
              })),
            },
          }}
        />
      </div>
    </AppShell>
  );
}
