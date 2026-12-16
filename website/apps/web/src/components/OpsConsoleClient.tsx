"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  KeyRound,
  Layers,
  Loader2,
  Power,
  RefreshCw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Webhook,
} from "lucide-react";
import { formatDateTimeLocale, formatEurCents, StatusBadge } from "@tango/ui";
import { InlineToastBanner, useToast } from "@/components/ui";

export interface OpsDashboardData {
  users: Array<{
    id: string;
    email: string;
    displayName: string;
    businessName: string;
    role: string;
    kycStatus: string;
  }>;
  sequestres: Array<{
    id: string;
    title: string;
    totalAmountCents: number;
    fundingMode: string;
    status: string;
    currentVersion: number;
  }>;
  milestones?: Array<{
    id: string;
    sequestreId: string;
    orderIndex: number;
    label: string;
    amountCents: number;
    fundedCents: number;
    releasedCents: number;
    refundedCents: number;
    status: string;
  }>;
  payments: Array<{
    id: string;
    sequestreId: string;
    method: string;
    scenario: string;
    amountCents: number;
    status: string;
    failureReason: string | null;
    createdAt: string | Date;
  }>;
  pspInstructions: Array<{
    id: string;
    sequestreId: string;
    milestoneId: string;
    instructionType: string;
    amountCents: number;
    status: string;
    failureReason: string | null;
    createdAt: string | Date;
  }>;
  disputes: Array<{
    id: string;
    sequestreId: string;
    milestoneId: string;
    openedByRole: string;
    openedByName: string;
    reason: string;
    evidenceFilesJson?: Array<{
      originalFilename: string;
      mimeType: string;
    }>;
    evidenceNotesJson: Array<{
      author: string;
      text: string;
      createdAtIso: string;
    }>;
    status: string;
    priorMilestoneState: string;
    internalOpsNotesJson: Array<{
      id: string;
      authorName: string;
      note: string;
      createdAtIso: string;
    }>;
    resolutionOutcome: string | null;
    resolutionExplanation: string | null;
    resolutionReleaseCents?: number | null;
    resolutionRefundCents?: number | null;
    createdAt: string | Date;
  }>;
  webhooks: Array<{
    id: string;
    eventId: string;
    eventType: string;
    processingStatus: string;
    attempts: number;
    lastError: string | null;
    createdAt: string | Date;
  }>;
  outbox: Array<{
    id: string;
    eventType: string;
    status: string;
    attempts: number;
    lastError: string | null;
    createdAt: string | Date;
  }>;
  audits: Array<{
    id: string;
    actorRole: string;
    actorLabel: string;
    action: string;
    summaryFr: string;
    createdAt: string | Date;
  }>;
  stage2?: {
    actorContext: {
      userId: string;
      userRole: "FREELANCER" | "OPS";
      staffRoles: readonly string[];
      authStrength: "SESSION_ONLY" | "WEBAUTHN_MFA" | "RECOVERY_CODE_MFA";
      mfaVerifiedAtMs: number | null;
      sessionIssuedAtMs: number;
    } | null;
    stepUpWindowMs?: number;
    releaseLevel: string;
    paymentsMode: string;
    feeCollectionEnabled?: boolean;
    ledgerChartVersion?: string;
    stage1Accounts?: Array<{
      code: string;
      nameFr: string;
      normalSide: "DEBIT" | "CREDIT";
    }>;
    chartV2Accounts?: Array<{
      code: string;
      nameFr: string;
      normalSide: "DEBIT" | "CREDIT";
    }>;
    makerCheckerThresholdCents?: number;
    blockedDecisions: readonly string[];
    emergencyStopActive: boolean;
    emergencyStopReason: string | null;
    aiKillSwitchActive: boolean;
    ledgerHealthy: boolean;
    ledgerViolationCount?: number;
    ledgerCheckedAtIso?: string;
    auditedSequestreCount: number;
    kycQueue: Array<{
      id: string;
      userId: string;
      providerAccountId: string;
      status: string;
      canAcceptFunding: boolean;
      canReceivePayout: boolean;
    }>;
    intentsQueue: Array<{
      id: string;
      sequestreId: string;
      rail: string;
      amountCents: number;
      status: string;
    }>;
    attemptsQueue: Array<{
      id: string;
      sequestreId: string;
      attemptNumber: number;
      providerReference: string | null;
      dispatchStatus: string;
      failureClassification: string | null;
    }>;
    unmatchedWebhooksCount: number;
    rejectedWebhooksCount: number;
    rejectedWebhooks?: Array<{
      id: string;
      claimedEventId: string | null;
      rejectionReason: string;
      createdAt: string | Date;
    }>;
    reconciliationRuns: Array<{
      id: string;
      matchedCount: number;
      exceptionCount: number;
      status: string;
      createdAt: string | Date;
    }>;
    reconciliationExceptions: Array<{
      id: string;
      sequestreId: string | null;
      exceptionCode: string;
      providerReference: string | null;
      expectedAmountCents?: number;
      actualAmountCents?: number;
      varianceCents: number;
      severity: string;
      status: string;
      ownerRole?: string;
      summary: string;
    }>;
    makerCheckerQueue: Array<{
      id: string;
      actionType: string;
      targetEntityId: string;
      amountCents: number;
      makerUserId: string;
      makerReason?: string;
      status: string;
    }>;
    quarantineObjects: Array<{
      storageKey: string;
      originalFilename: string;
      quarantineStatus: string;
      scannerVerdict: string | null;
      legalHold: boolean;
    }>;
    aiGovernance: {
      costCentsPerActiveUser: number;
      thresholdCentsPerActiveUser: number;
      alertTriggered: boolean;
      totalJobs: number;
      sampledCount: number;
      jobs?: Array<{
        id: string;
        jobKind: string;
        model: string;
        promptVersion: string;
        status: string;
        tokensIn: number;
        tokensOut: number;
        costEuroCents: number;
        sampledForWeeklyReview: boolean;
        humanDecision: string | null;
        createdAt: string | Date;
      }>;
    };
    privilegedAuditCount: number;
    privilegedAudits?: Array<{
      id: string;
      actorUserId: string;
      authStrength: string;
      actionKind: string;
      accessCategory: string;
      justification: string;
      createdAt: string | Date;
    }>;
  };
}

type OpsPrimaryView =
  | "all"
  | "overview_disputes"
  | "stage2_governance"
  | "recon_ledger"
  | "webhooks_outbox"
  | "ai_governance";

type DisputeOutcome =
  | "RESUME_DELIVERY"
  | "RELEASE_PRINCIPAL"
  | "REFUND_ALL"
  | "SPLIT_REFUND_RELEASE"
  | "CLOSE_WITHOUT_MOVEMENT";

function formatCentsToEuroInput(cents: number): string {
  if (cents % 100 === 0) {
    return String(cents / 100);
  }
  return (cents / 100).toFixed(2);
}

function formatCountdownMmSs(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function OpsConsoleClient({ data }: { data: OpsDashboardData }) {
  const router = useRouter();
  const toast = useToast();

  const [busy, setBusy] = useState(false);
  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Default "all" keeps both ops-stage2-governance-panel and ops-disputes-section mounted & visible immediately for E2E!
  const [primaryView, setPrimaryView] = useState<OpsPrimaryView>("all");
  const [stage2Tab, setStage2Tab] = useState<
    "recon" | "kyc" | "intents" | "maker_checker" | "quarantine_ai"
  >("recon");
  const [showChartV2Drawer, setShowChartV2Drawer] = useState<boolean>(false);
  const [expandedClosedDisputeIds, setExpandedClosedDisputeIds] = useState<
    Record<string, boolean>
  >({});
  const [expandedVarianceIds, setExpandedVarianceIds] = useState<
    Record<string, boolean>
  >({});

  // Live MFA Step-Up & Coupe-circuit local states (prevents stale prop races before router.refresh completes!)
  const stepUpWindowMs = data.stage2?.stepUpWindowMs ?? 10 * 60 * 1000;
  const [localMfaVerifiedAtMs, setLocalMfaVerifiedAtMs] = useState<
    number | null
  >(data.stage2?.actorContext?.mfaVerifiedAtMs ?? null);
  const [localAuthStrength, setLocalAuthStrength] = useState<string>(
    data.stage2?.actorContext?.authStrength ?? "SESSION_ONLY"
  );
  const [overrideEmergencyStopActive, setOverrideEmergencyStopActive] =
    useState<boolean | null>(null);
  const [overrideAiKillSwitchActive, setOverrideAiKillSwitchActive] =
    useState<boolean | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);

  const effectiveEmergencyStopActive =
    overrideEmergencyStopActive ?? Boolean(data.stage2?.emergencyStopActive);
  const effectiveAiKillSwitchActive =
    overrideAiKillSwitchActive ?? Boolean(data.stage2?.aiKillSwitchActive);

  useEffect(() => {
    setLocalMfaVerifiedAtMs(data.stage2?.actorContext?.mfaVerifiedAtMs ?? null);
    setLocalAuthStrength(
      data.stage2?.actorContext?.authStrength ?? "SESSION_ONLY"
    );
  }, [
    data.stage2?.actorContext?.mfaVerifiedAtMs,
    data.stage2?.actorContext?.authStrength,
  ]);

  useEffect(() => {
    setNowMs(Date.now());
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const mfaRemainingMs =
    localMfaVerifiedAtMs !== null && nowMs !== null
      ? Math.max(0, localMfaVerifiedAtMs + stepUpWindowMs - nowMs)
      : 0;
  const isMfaFresh =
    (localAuthStrength === "WEBAUTHN_MFA" ||
      localAuthStrength === "RECOVERY_CODE_MFA") &&
    (nowMs === null
      ? localMfaVerifiedAtMs !== null
      : mfaRemainingMs > 0);

  // Lookup maps for Sequestres & Milestones (crucial for accurate dispute split amounts!)
  const sequestreById = useMemo(() => {
    const map = new Map<string, OpsDashboardData["sequestres"][number]>();
    for (const s of data.sequestres) {
      map.set(s.id, s);
    }
    return map;
  }, [data.sequestres]);

  const milestoneById = useMemo(() => {
    const map = new Map<
      string,
      NonNullable<OpsDashboardData["milestones"]>[number]
    >();
    for (const m of data.milestones ?? []) {
      map.set(m.id, m);
    }
    return map;
  }, [data.milestones]);

  const getDisputeDefaultSplitEuros = (disputeId: string) => {
    const dispute = data.disputes.find((item) => item.id === disputeId);
    const ms = dispute ? milestoneById.get(dispute.milestoneId) : undefined;
    const remainingSecuredCents = ms
      ? Math.max(0, ms.fundedCents - ms.releasedCents - ms.refundedCents)
      : 300_000;
    const halfRefundCents = Math.floor(remainingSecuredCents / 2);
    const halfReleaseCents = remainingSecuredCents - halfRefundCents;
    return {
      remainingSecuredCents,
      refundStr: formatCentsToEuroInput(halfRefundCents),
      releaseStr: formatCentsToEuroInput(halfReleaseCents),
    };
  };

  // Per-dispute resolution form state
  const [outcomeByDispute, setOutcomeByDispute] = useState<
    Record<string, DisputeOutcome>
  >({});
  const [refundEurosByDispute, setRefundEurosByDispute] = useState<
    Record<string, string>
  >({});
  const [releaseEurosByDispute, setReleaseEurosByDispute] = useState<
    Record<string, string>
  >({});
  const [notesByDispute, setNotesByDispute] = useState<Record<string, string>>(
    {}
  );
  const [internalNotesByDispute, setInternalNotesByDispute] = useState<
    Record<string, string>
  >({});

  const callOpsApi = async (
    payload: Record<string, unknown>,
    actionKey: string
  ) => {
    setBusy(true);
    setPendingActionKey(actionKey);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/ops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as Record<string, unknown>;
      if (!res.ok || !json.ok) {
        const msg = String(json.error ?? "Erreur lors de l'action Opérations");
        setError(msg);
        toast.error("Action Opérations bloquée", msg);
        return null;
      }
      router.refresh();
      return json;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur réseau";
      setError(msg);
      toast.error("Erreur réseau", msg);
      return null;
    } finally {
      setBusy(false);
      setPendingActionKey(null);
    }
  };

  const handleTransitionDispute = async (
    disputeId: string,
    nextStatus: "AWAITING_INFO" | "UNDER_REVIEW"
  ) => {
    const res = await callOpsApi(
      {
        action: "update_dispute_note",
        disputeId,
        nextStatus,
        internalNote:
          internalNotesByDispute[disputeId] ??
          "Dossier pris en charge par l'analyste Opérations.",
      },
      `dispute_transition:${disputeId}:${nextStatus}`
    );
    if (res) {
      const msg = `Statut du litige mis à jour vers ${nextStatus}.`;
      setFeedback(msg);
      toast.info("Instruction litige mise à jour", msg);
    }
  };

  const handleResolveDispute = async (disputeId: string) => {
    const outcome = outcomeByDispute[disputeId] ?? "SPLIT_REFUND_RELEASE";
    const defaults = getDisputeDefaultSplitEuros(disputeId);
    const refundCents = Math.round(
      (Number(refundEurosByDispute[disputeId] ?? defaults.refundStr) || 0) * 100
    );
    const releaseCents = Math.round(
      (Number(releaseEurosByDispute[disputeId] ?? defaults.releaseStr) || 0) *
        100
    );
    const explanation =
      notesByDispute[disputeId] ||
      `Décision humaine Opérations (${outcome}) après revue contradictoire des preuves.`;

    const res = await callOpsApi(
      {
        action: "resolve_dispute",
        disputeId,
        outcome,
        refundAmountCents:
          outcome === "SPLIT_REFUND_RELEASE" ? refundCents : undefined,
        releaseAmountCents:
          outcome === "SPLIT_REFUND_RELEASE" ? releaseCents : undefined,
        explanation,
        moveToChangesRequested: outcome === "RESUME_DELIVERY" ? true : undefined,
      },
      `resolve_dispute:${disputeId}`
    );
    if (res) {
      const msg = `Litige résolu par décision humaine (${outcome}). Les écritures comptables en partie double ont été générées via les webhooks PSP simulés.`;
      setFeedback(msg);
      toast.success(`Litige résolu (${outcome})`, msg);
    }
  };

  // Live Badge Counts
  const openDisputesCount = data.disputes.filter(
    (d) => !["RESOLVED", "CLOSED"].includes(d.status)
  ).length;
  const totalContractVolumeCents = data.sequestres.reduce(
    (acc, s) => acc + s.totalAmountCents,
    0
  );
  const activeAlertsCount =
    (effectiveEmergencyStopActive ? 1 : 0) +
    (effectiveAiKillSwitchActive ? 1 : 0) +
    (data.stage2 && !data.stage2.ledgerHealthy ? 1 : 0);
  const reconExceptionsCount =
    data.stage2?.reconciliationExceptions.length ?? 0;
  const totalWebhooksAndOutbox =
    data.webhooks.length +
    data.outbox.length +
    (data.stage2?.unmatchedWebhooksCount ?? 0);
  const aiTotalJobs = data.stage2?.aiGovernance.totalJobs ?? 0;

  const showSection = (target: Exclude<OpsPrimaryView, "all">) =>
    primaryView === "all" || primaryView === target;

  const productionAccountsList = data.stage2?.chartV2Accounts ?? [];
  const stage1AccountsList = data.stage2?.stage1Accounts ?? [];

  return (
    <div className="space-y-6 min-w-0 max-w-full overflow-x-clip">
      {/* High-Contrast Emergency Stop Active Banner */}
      {effectiveEmergencyStopActive && (
        <div
          role="alert"
          data-testid="ops-emergency-stop-active-banner"
          className="bg-[#9e2a10] text-[#FAF6F0] border-2 border-[#E85D3D] rounded-sm p-4 sm:p-5 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-4 min-w-0"
        >
          <div className="flex items-start gap-3 min-w-0">
            <AlertOctagon
              className="w-6 h-6 text-[#F2B880] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1 min-w-0">
              <div className="font-mono text-xs uppercase tracking-wider font-bold text-[#F2B880] break-words">
                COUPE-CIRCUIT FINANCIER ACTIF · ARRÊT D&apos;URGENCE EN COURS
              </div>
              <p className="text-sm leading-relaxed break-words">
                Les nouveaux encaissements entrants et les décaissements de libération de jalons sont gelés. Conformément aux règles Stage 2, les remboursements supervisés, la réception des webhooks PSP, le rapprochement et l&apos;instruction des litiges restent opérationnels.
              </p>
              {data.stage2?.emergencyStopReason && (
                <div className="text-xs font-mono text-[#FAF6F0]/85 break-words">
                  Motif enregistré : {data.stage2.emergencyStopReason}
                </div>
              )}
            </div>
          </div>
          <span className="font-mono text-xs uppercase px-3 py-1.5 bg-black/25 border border-[#F2B880]/40 rounded-sm self-start md:self-center shrink-0">
            MFA requis pour levée
          </span>
        </div>
      )}

      {/* AI Kill-Switch Active Banner */}
      {effectiveAiKillSwitchActive && (
        <div
          role="status"
          data-testid="ops-ai-killswitch-active-banner"
          className="bg-[#F2B880]/35 border-2 border-[#E85D3D] text-[#1F2440] rounded-sm p-4 flex flex-wrap items-center justify-between gap-3 text-xs font-mono min-w-0"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle
              className="w-5 h-5 text-[#E85D3D] shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0 break-words">
              <strong className="uppercase">Coupe-circuit Copilot IA actif :</strong>{" "}
              Les nouvelles tâches d&apos;analyse IA asynchrone sont suspendues sur l&apos;ensemble de la plateforme.
            </div>
          </div>
          <StatusBadge label="AI KILL-SWITCH ON" tone="warning" />
        </div>
      )}

      {/* Smooth Inline Toast / Status Feedback */}
      {feedback && (
        <InlineToastBanner
          data-testid="ops-feedback-banner"
          tone="success"
          title="Opération confirmée"
          message={feedback}
          onDismiss={() => setFeedback(null)}
        />
      )}
      {error && (
        <InlineToastBanner
          data-testid="ops-error-banner"
          tone="error"
          title="Refus de sécurité / Validation serveur"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Sticky Segmented Workspace Tabs + Live Counter Badges */}
      <nav
        aria-label="Sections de la console Opérations"
        className="sticky top-0 z-20 bg-[#FAF6F0]/95 backdrop-blur-sm py-2.5 border-b border-[#1F2440]/15"
      >
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(
            [
              {
                key: "all" as const,
                label: "Vue complète",
                badge: "Tout",
                alert: false,
              },
              {
                key: "overview_disputes" as const,
                label: "Vue d'ensemble & Litiges",
                badge:
                  openDisputesCount > 0
                    ? `${openDisputesCount} actif(s)`
                    : `${data.disputes.length}`,
                alert: openDisputesCount > 0,
              },
              {
                key: "stage2_governance" as const,
                label: "Gouvernance Stage 2 (R0, MFA & Coupe-circuits)",
                badge: data.stage2?.releaseLevel ?? "R0",
                alert: activeAlertsCount > 0,
              },
              {
                key: "recon_ledger" as const,
                label: "Réconciliation & Grand Livre (CHART_V2)",
                badge:
                  reconExceptionsCount > 0
                    ? `${reconExceptionsCount} écart(s)`
                    : "Sain",
                alert: reconExceptionsCount > 0,
              },
              {
                key: "webhooks_outbox" as const,
                label: "Webhooks & Outbox",
                badge: String(totalWebhooksAndOutbox),
                alert: (data.stage2?.unmatchedWebhooksCount ?? 0) > 0,
              },
              {
                key: "ai_governance" as const,
                label: "Gouvernance IA",
                badge: `${aiTotalJobs} jobs`,
                alert: Boolean(data.stage2?.aiGovernance.alertTriggered),
              },
            ] as const
          ).map((tab) => {
            const active = primaryView === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                data-testid={`ops-primary-tab-${tab.key}`}
                onClick={() => setPrimaryView(tab.key)}
                className={`tango-btn-press inline-flex items-center gap-2 px-3 py-2 rounded-sm text-xs font-mono whitespace-nowrap border transition-all ${
                  active
                    ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440] shadow-sm"
                    : "bg-white text-[#1F2440] border-[#1F2440]/20 hover:border-[#1F2440]/60"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`px-1.5 py-0.5 text-[10px] rounded-sm tabular-nums font-bold ${
                    tab.alert
                      ? "bg-[#E85D3D] text-white"
                      : active
                        ? "bg-white/15 text-[#F2B880]"
                        : "bg-[#FAF6F0] text-[#6B7290]"
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Executive Summary Metrics & Safety Invariant Strip */}
      {showSection("overview_disputes") && (
        <div className="space-y-4 min-w-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#1F2440]/20 p-4 rounded-sm space-y-1">
              <div className="text-[11px] font-mono uppercase text-[#6B7290]">
                Séquestres supervisés
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-[#1F2440]">
                {data.sequestres.length}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#6B7290]">
                Volume cumulé : {formatEurCents(totalContractVolumeCents)}
              </div>
            </div>

            <div className="bg-white border border-[#1F2440]/20 p-4 rounded-sm space-y-1">
              <div className="text-[11px] font-mono uppercase text-[#E85D3D]">
                Litiges à instruire
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-[#1F2440]">
                {openDisputesCount}{" "}
                <span className="text-sm font-normal text-[#6B7290]">
                  / {data.disputes.length}
                </span>
              </div>
              <div className="text-[11px] font-mono text-[#6B7290]">
                100 % médiation humaine motivée
              </div>
            </div>

            <div className="bg-white border border-[#1F2440]/20 p-4 rounded-sm space-y-1">
              <div className="text-[11px] font-mono uppercase text-emerald-800">
                Invariant Grand Livre
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-emerald-900">
                {data.stage2?.ledgerHealthy !== false ? "100 % SAIN" : "ALERTE"}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#6B7290]">
                {data.stage2?.auditedSequestreCount ?? data.sequestres.length} séq. audités ·{" "}
                {data.stage2?.ledgerViolationCount ?? 0} violation
              </div>
            </div>

            <div className="bg-[#1F2440] text-[#FAF6F0] border border-[#1F2440] p-4 rounded-sm space-y-1">
              <div className="text-[11px] font-mono uppercase text-[#F2B880] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Fenêtre MFA Step-Up</span>
              </div>
              <div className="font-mono tabular-nums text-xl font-bold">
                {isMfaFresh
                  ? nowMs !== null
                    ? `${formatCountdownMmSs(mfaRemainingMs)} restantes`
                    : "WEBAUTHN ACTIF"
                  : "SESSION STANDARD"}
              </div>
              <div className="text-[11px] font-mono text-[#A8ADC4]">
                {isMfaFresh
                  ? "Autorité critique déverrouillée (10 min)"
                  : "Assertion WebAuthn requise pour coupe-circuit"}
              </div>
            </div>
          </div>

          <div className="p-4 bg-white border-2 border-[#1F2440] rounded-sm flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs font-mono">
            <div>
              <strong className="text-[#E85D3D] uppercase">
                Contrôles d&apos;intégrité Opérations :
              </strong>{" "}
              Aucun éditeur arbitraire de solde n&apos;existe. Toute modification de solde provient exclusivement d&apos;une instruction PSP simulée suivie d&apos;un webhook signé et d&apos;une écriture immuable en partie double. Aucune IA ne peut trancher un litige.
            </div>
            <StatusBadge label="STAFF ONLY · HUMAN REVIEW" tone="info" />
          </div>
        </div>
      )}

      {/* Stage 2 Commercial Operations & Governance Console */}
      {data.stage2 &&
        (showSection("stage2_governance") ||
          showSection("recon_ledger") ||
          showSection("ai_governance")) && (
          <section
            id="ops-sec-stage2"
            data-testid="ops-stage2-governance-panel"
            className="bg-white border-2 border-[#1F2440]/30 p-4 sm:p-6 rounded-sm shadow-[0_1px_2px_rgba(31,36,64,0.04)] space-y-5 min-w-0 max-w-full"
          >
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-[#1F2440]/15 min-w-0">
              <div className="space-y-2 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs uppercase text-[#E85D3D] font-bold">
                    Fondation Commerciale Stage 2 · Niveau{" "}
                    {data.stage2.releaseLevel}
                  </span>
                  <StatusBadge
                    label={`Mode: ${data.stage2.paymentsMode}`}
                    tone="info"
                  />
                  <StatusBadge
                    label={
                      data.stage2.ledgerHealthy
                        ? `Grand Livre Sain (${data.stage2.auditedSequestreCount} séquestres)`
                        : "Alerte Invariant Grand Livre"
                    }
                    tone={data.stage2.ledgerHealthy ? "success" : "danger"}
                  />
                  <StatusBadge
                    label={`Auth: ${localAuthStrength}`}
                    tone={isMfaFresh ? "success" : "warning"}
                  />
                  {/* Live MFA Countdown Pill */}
                  <span
                    data-testid="ops-mfa-countdown-pill"
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-mono tabular-nums uppercase border rounded-sm ${
                      isMfaFresh
                        ? "bg-emerald-950/10 text-emerald-900 border-emerald-700/35"
                        : "bg-[#FAF6F0] text-[#6B7290] border-[#1F2440]/20"
                    }`}
                  >
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    {isMfaFresh
                      ? nowMs !== null
                        ? `MFA actif · ${formatCountdownMmSs(mfaRemainingMs)}`
                        : "MFA actif (10 min)"
                      : "MFA Step-Up inactif"}
                  </span>
                </div>

                <h2 className="font-editorial text-xl sm:text-2xl break-words">
                  Autorité Staff MFA, Coupe-Circuits, Rapprochement &amp; Gates{" "}
                  {data.stage2.releaseLevel}
                </h2>

                <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono text-[#6B7290] break-words">
                  <span>
                    Gates externes bloqués ({data.stage2.blockedDecisions.length}) :
                  </span>
                  {data.stage2.blockedDecisions.map((dec) => (
                    <span
                      key={dec}
                      className="px-2 py-0.5 bg-[#FAF6F0] border border-[#E0D7C9] text-[#1F2440] rounded-sm text-[11px]"
                    >
                      {dec}
                    </span>
                  ))}
                  <span className="ml-1">
                    · Audits privilégiés :{" "}
                    <strong className="text-[#1F2440] tabular-nums">
                      {data.stage2.privilegedAuditCount}
                    </strong>
                  </span>
                  {data.stage2.actorContext?.staffRoles &&
                    data.stage2.actorContext.staffRoles.length > 0 && (
                      <span className="break-all sm:break-normal">
                        · Rôles RBAC :{" "}
                        <strong className="text-[#1F2440]">
                          {data.stage2.actorContext.staffRoles.join(", ")}
                        </strong>
                      </span>
                    )}
                </div>
              </div>

              {/* Critical Governance Controls */}
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                {data.stage2.paymentsMode === "simulated" && (
                  <button
                    type="button"
                    data-testid="ops-step-up-webauthn-btn"
                    disabled={busy}
                    onClick={async () => {
                      const res = await callOpsApi(
                        {
                          action: "step_up_webauthn_demo",
                        },
                        "step_up_mfa"
                      );
                      if (res) {
                        if (typeof res.authStrength === "string") {
                          setLocalAuthStrength(res.authStrength);
                        }
                        if (typeof res.mfaVerifiedAtMs === "number") {
                          setLocalMfaVerifiedAtMs(res.mfaVerifiedAtMs);
                        }
                        const msg =
                          "Session Staff élevée par assertion WebAuthn MFA (fenêtre serveur de 10 min active).";
                        setFeedback(msg);
                        toast.success("MFA WebAuthn vérifié (10 min)", msg);
                      }
                    }}
                    className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-2 bg-[#1F2440] hover:bg-[#2a3156] disabled:opacity-60 text-white text-xs font-mono uppercase rounded-sm transition-colors text-left"
                  >
                    {pendingActionKey === "step_up_mfa" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <KeyRound className="w-3.5 h-3.5 text-[#F2B880] shrink-0" aria-hidden="true" />
                    )}
                    <span>Step-Up MFA WebAuthn (10 min)</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="ops-toggle-emergency-stop-btn"
                  disabled={busy}
                  onClick={async () => {
                    const nextActive = !effectiveEmergencyStopActive;
                    const res = await callOpsApi(
                      {
                        action: "toggle_emergency_stop",
                        active: nextActive,
                        reason: nextActive
                          ? "Activation manuelle Arrêt d'Urgence (test gouvernance Opérations)."
                          : "Levée Arrêt d'Urgence après vérification d'intégrité.",
                      },
                      "toggle_emergency_stop"
                    );
                    if (res) {
                      const confirmedActive =
                        typeof res.emergencyStopActive === "boolean"
                          ? res.emergencyStopActive
                          : nextActive;
                      setOverrideEmergencyStopActive(confirmedActive);
                      const msg = confirmedActive
                        ? "Arrêt d'Urgence financier ACTIVÉ (nouveaux encaissements et décaissements de jalons gelés ; remboursements supervisés, webhooks et rapprochement maintenus)."
                        : "Arrêt d'Urgence financier DÉSACTIVÉ.";
                      setFeedback(msg);
                      if (confirmedActive) {
                        toast.warning("Arrêt d'Urgence ACTIVÉ", msg);
                      } else {
                        toast.success("Arrêt d'Urgence DÉSACTIVÉ", msg);
                      }
                    }
                  }}
                  className={`tango-btn-press inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase rounded-sm border transition-colors disabled:opacity-60 text-left ${
                    effectiveEmergencyStopActive
                      ? "bg-[#E85D3D] hover:bg-[#d14c2d] text-white border-[#E85D3D]"
                      : "bg-[#FAF6F0] text-[#1F2440] border-[#1F2440]/40 hover:border-[#E85D3D] hover:text-[#E85D3D]"
                  }`}
                >
                  {pendingActionKey === "toggle_emergency_stop" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Power className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {effectiveEmergencyStopActive
                      ? "Lever Arrêt d'Urgence (ACTIF)"
                      : "Activer Arrêt d'Urgence"}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="ops-toggle-ai-kill-switch-btn"
                  disabled={busy}
                  onClick={async () => {
                    const nextActive = !effectiveAiKillSwitchActive;
                    const res = await callOpsApi(
                      {
                        action: "toggle_ai_kill_switch",
                        active: nextActive,
                        reason: nextActive
                          ? "Suspension préventive des tâches Copilot IA."
                          : "Réactivation supervisée des tâches Copilot IA.",
                      },
                      "toggle_ai_kill_switch"
                    );
                    if (res) {
                      const confirmedActive =
                        typeof res.aiKillSwitchActive === "boolean"
                          ? res.aiKillSwitchActive
                          : nextActive;
                      setOverrideAiKillSwitchActive(confirmedActive);
                      const msg = confirmedActive
                        ? "Coupe-circuit IA ACTIVÉ."
                        : "Coupe-circuit IA DÉSACTIVÉ.";
                      setFeedback(msg);
                      toast.info("Gouvernance IA mise à jour", msg);
                    }
                  }}
                  className={`tango-btn-press inline-flex items-center gap-1.5 px-3 py-2 border text-xs font-mono uppercase rounded-sm transition-colors disabled:opacity-60 text-left ${
                    effectiveAiKillSwitchActive
                      ? "bg-[#F2B880]/40 border-[#E85D3D] text-[#1F2440]"
                      : "bg-white border-[#1F2440]/30 hover:bg-[#FAF6F0] text-[#1F2440]"
                  }`}
                >
                  {pendingActionKey === "toggle_ai_kill_switch" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Bot className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {effectiveAiKillSwitchActive
                      ? "Réactiver IA (Kill-Switch ON)"
                      : "Coupe-circuit IA"}
                  </span>
                </button>
              </div>
            </div>

            {/* Stage 2 Operational Queues Sub-Tabs */}
            <div className="flex flex-wrap gap-2 text-xs font-mono border-b border-[#1F2440]/15 pb-3">
              {(
                [
                  [
                    "recon",
                    `Rapprochement & Exceptions (${data.stage2.reconciliationExceptions.length})`,
                  ],
                  ["kyc", `KYC & Restrictions (${data.stage2.kycQueue.length})`],
                  [
                    "intents",
                    `Intents (${data.stage2.intentsQueue.length}) & Webhooks Orphelins (${data.stage2.unmatchedWebhooksCount})`,
                  ],
                  [
                    "maker_checker",
                    `Maker / Checker (${data.stage2.makerCheckerQueue.length})`,
                  ],
                  [
                    "quarantine_ai",
                    `Quarantaine (${data.stage2.quarantineObjects.length}) & Coût IA`,
                  ],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  data-testid={`ops-stage2-tab-${tabKey}`}
                  onClick={() => setStage2Tab(tabKey)}
                  className={`tango-btn-press px-3 py-1.5 rounded-sm uppercase transition-colors ${
                    stage2Tab === tabKey
                      ? "bg-[#1F2440] text-white"
                      : "bg-[#FAF6F0] text-[#1F2440] hover:bg-[#1F2440]/10"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {stage2Tab === "recon" && (
              <div className="space-y-4 text-xs font-mono">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="tabular-nums">
                    Exécutions de rapprochement :{" "}
                    <strong>{data.stage2.reconciliationRuns.length}</strong> ·
                    Webhooks rejetés (hors inbox) :{" "}
                    <strong>{data.stage2.rejectedWebhooksCount}</strong>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="ops-run-recon-btn"
                      disabled={busy}
                      onClick={async () => {
                        const res = await callOpsApi(
                          {
                            action: "run_demo_settlement_reconciliation",
                            injectVariance: false,
                          },
                          "run_recon_clean"
                        );
                        if (res) {
                          const msg =
                            "Cycle de rapprochement indépendant exécuté et journalisé.";
                          setFeedback(msg);
                          toast.success("Rapprochement CLEAN exécuté", msg);
                        }
                      }}
                      className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#E85D3D] hover:bg-[#d14e30] disabled:opacity-60 text-white uppercase rounded-sm transition-colors"
                    >
                      {pendingActionKey === "run_recon_clean" && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      )}
                      <span>Exécuter un rapprochement de règlement</span>
                    </button>

                    <button
                      type="button"
                      data-testid="ops-run-recon-variance-btn"
                      disabled={busy}
                      onClick={async () => {
                        const res = await callOpsApi(
                          {
                            action: "run_demo_settlement_reconciliation",
                            injectVariance: true,
                          },
                          "run_recon_variance"
                        );
                        if (res) {
                          const msg =
                            "Cycle de rapprochement avec injection d'écart de démonstration (+1 250,00 €) journalisé.";
                          setFeedback(msg);
                          toast.warning("Écart de règlement détecté", msg);
                        }
                      }}
                      className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF6F0] hover:bg-[#1F2440]/10 border border-[#1F2440]/30 disabled:opacity-60 text-[#1F2440] uppercase rounded-sm transition-colors"
                    >
                      {pendingActionKey === "run_recon_variance" && (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      )}
                      <span>Simuler écart (+1 250 €)</span>
                    </button>
                  </div>
                </div>

                <div
                  data-testid="ops-recon-runs-list"
                  className="divide-y divide-[#1F2440]/10"
                >
                  {data.stage2.reconciliationRuns.length === 0 ? (
                    <div className="py-2 text-[#6B7290]">
                      Aucun rapprochement exécuté dans cette session.
                    </div>
                  ) : (
                    data.stage2.reconciliationRuns.map((r) => (
                      <div
                        key={r.id}
                        className="py-2.5 flex items-center justify-between gap-2 tabular-nums"
                      >
                        <div>
                          <strong>Run #{r.id.slice(0, 8)}</strong> · Rapprochés :{" "}
                          {r.matchedCount} · Écarts : {r.exceptionCount} ·{" "}
                          {formatDateTimeLocale(r.createdAt)}
                        </div>
                        <StatusBadge
                          label={r.status}
                          tone={r.exceptionCount === 0 ? "success" : "danger"}
                        />
                      </div>
                    ))
                  )}
                </div>

                {/* Scannable Variance / Exception Inspection Drawers */}
                {data.stage2.reconciliationExceptions.length > 0 && (
                  <div className="p-4 bg-[#FAF6F0] border border-[#E85D3D]/45 rounded-sm space-y-2.5">
                    <div className="font-bold text-[#E85D3D] uppercase flex items-center justify-between">
                      <span>
                        Exceptions de rapprochement ouvertes (
                        {data.stage2.reconciliationExceptions.length})
                      </span>
                      <span className="text-[11px] text-[#6B7290]">
                        Cliquez sur un écart pour ouvrir le détail
                      </span>
                    </div>
                    {data.stage2.reconciliationExceptions.map((ex) => {
                      const open = Boolean(expandedVarianceIds[ex.id]);
                      return (
                        <div
                          key={ex.id}
                          className="bg-white border border-[#1F2440]/20 rounded-sm overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedVarianceIds((prev) => ({
                                ...prev,
                                [ex.id]: !open,
                              }))
                            }
                            className="w-full p-3 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-[#FAF6F0]/50"
                          >
                            <div className="tabular-nums">
                              <strong>[{ex.severity}]</strong> {ex.exceptionCode}{" "}
                              · Variance :{" "}
                              <strong className="text-[#E85D3D]">
                                {formatEurCents(ex.varianceCents)}
                              </strong>{" "}
                              — {ex.summary}
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge label={ex.status} tone="danger" />
                              {open ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </div>
                          </button>
                          {open && (
                            <div className="px-3 pb-3 pt-2 border-t border-[#1F2440]/10 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-[#6B7290] tabular-nums">
                              <div>
                                Réf PSP :{" "}
                                <strong className="text-[#1F2440]">
                                  {ex.providerReference ?? "—"}
                                </strong>
                              </div>
                              <div>
                                Attendu :{" "}
                                <strong className="text-[#1F2440]">
                                  {formatEurCents(ex.expectedAmountCents ?? 0)}
                                </strong>
                              </div>
                              <div>
                                Constaté :{" "}
                                <strong className="text-[#1F2440]">
                                  {formatEurCents(ex.actualAmountCents ?? 0)}
                                </strong>
                              </div>
                              <div>
                                Rôle assigné :{" "}
                                <strong className="text-[#1F2440]">
                                  {ex.ownerRole ?? "FINANCE_OPERATOR"}
                                </strong>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {stage2Tab === "kyc" && (
              <div className="divide-y divide-[#1F2440]/10 text-xs font-mono">
                {data.stage2.kycQueue.map((k) => (
                  <div
                    key={k.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold">
                        User {k.userId} · Compte PSP {k.providerAccountId}
                      </div>
                      <div className="text-[#6B7290]">
                        Financement autorisé :{" "}
                        <strong>{k.canAcceptFunding ? "OUI" : "NON"}</strong> ·
                        Décaissement autorisé :{" "}
                        <strong>{k.canReceivePayout ? "OUI" : "NON"}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={k.status}
                        tone={k.status === "VERIFIED" ? "success" : "warning"}
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          const res = await callOpsApi(
                            {
                              action: "recheck_freelancer_kyc",
                              userId: k.userId,
                            },
                            `kyc:${k.userId}`
                          );
                          if (res) {
                            const msg = `Capacités KYC revérifiées pour ${k.userId}.`;
                            setFeedback(msg);
                            toast.success("KYC revérifié", msg);
                          }
                        }}
                        className="tango-btn-press inline-flex items-center gap-1 px-2.5 py-1 border border-[#1F2440]/30 hover:bg-[#FAF6F0] rounded-sm disabled:opacity-60"
                      >
                        {pendingActionKey === `kyc:${k.userId}` && (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        )}
                        <span>Revérifier KYC</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {stage2Tab === "intents" && (
              <div className="space-y-3 text-xs font-mono">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Intents durables ({data.stage2.intentsQueue.length}) ·
                    Tentatives ({data.stage2.attemptsQueue.length}) · Webhooks en
                    quarantaine ({data.stage2.unmatchedWebhooksCount})
                  </span>
                  <button
                    type="button"
                    data-testid="ops-replay-unmatched-btn"
                    disabled={busy}
                    onClick={async () => {
                      const res = await callOpsApi(
                        {
                          action: "replay_unmatched_webhooks",
                        },
                        "replay_unmatched"
                      );
                      if (res) {
                        const msg =
                          "Rejeu des webhooks en quarantaine exécuté.";
                        setFeedback(msg);
                        toast.info("Webhooks orphelins rejoués", msg);
                      }
                    }}
                    className="tango-btn-press inline-flex items-center gap-1.5 px-2.5 py-1 border border-[#1F2440]/30 hover:bg-[#FAF6F0] rounded-sm uppercase disabled:opacity-60"
                  >
                    {pendingActionKey === "replay_unmatched" && (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    )}
                    <span>Rejouer Webhooks Orphelins</span>
                  </button>
                </div>
                <div className="divide-y divide-[#1F2440]/10 max-h-56 overflow-y-auto">
                  {data.stage2.intentsQueue.map((intent) => (
                    <div
                      key={intent.id}
                      className="py-2 flex items-center justify-between tabular-nums"
                    >
                      <div>
                        Intent #{intent.id.slice(0, 8)} · Rail {intent.rail} ·{" "}
                        {formatEurCents(intent.amountCents)}
                      </div>
                      <StatusBadge label={intent.status} tone="info" />
                    </div>
                  ))}
                  {data.stage2.attemptsQueue.map((att) => (
                    <div
                      key={att.id}
                      className="py-2 flex items-center justify-between text-[#6B7290]"
                    >
                      <div>
                        Attempt #{att.attemptNumber} · Ref:{" "}
                        {att.providerReference ?? "pending"}
                        {att.failureClassification
                          ? ` (${att.failureClassification})`
                          : ""}
                      </div>
                      <StatusBadge label={att.dispatchStatus} tone="neutral" />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {stage2Tab === "maker_checker" && (
              <div className="space-y-2 text-xs font-mono">
                <div className="text-[11px] text-[#6B7290] tabular-nums">
                  Seuil de double signature Maker / Checker :{" "}
                  <strong className="text-[#1F2440]">
                    {formatEurCents(
                      data.stage2.makerCheckerThresholdCents ?? 100_000
                    )}
                  </strong>{" "}
                  (séparation stricte `makerUserId !== checkerUserId`)
                </div>
                <div className="divide-y divide-[#1F2440]/10">
                  {data.stage2.makerCheckerQueue.length === 0 ? (
                    <div className="py-2 text-[#6B7290]">
                      Aucune demande Maker/Checker en attente.
                    </div>
                  ) : (
                    data.stage2.makerCheckerQueue.map((mc) => (
                      <div
                        key={mc.id}
                        className="py-2 flex items-center justify-between gap-2 tabular-nums"
                      >
                        <div>
                          <strong>{mc.actionType}</strong> · Cible{" "}
                          {mc.targetEntityId} · {formatEurCents(mc.amountCents)}{" "}
                          (Maker: {mc.makerUserId})
                        </div>
                        <StatusBadge label={mc.status} tone="warning" />
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {stage2Tab === "quarantine_ai" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
                <div className="p-3.5 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-sm space-y-2">
                  <div className="font-bold uppercase">
                    Quarantaine Documentaire (
                    {data.stage2.quarantineObjects.length})
                  </div>
                  {data.stage2.quarantineObjects.length === 0 ? (
                    <div className="text-[#6B7290]">
                      Aucun objet en quarantaine.
                    </div>
                  ) : (
                    data.stage2.quarantineObjects.map((q) => (
                      <div
                        key={q.storageKey}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate">
                          {q.originalFilename}
                          {q.legalHold ? " [LEGAL HOLD]" : ""}
                        </span>
                        <StatusBadge
                          label={q.quarantineStatus}
                          tone={
                            q.quarantineStatus === "CLEAN"
                              ? "success"
                              : q.quarantineStatus === "REJECTED"
                                ? "danger"
                                : "warning"
                          }
                        />
                      </div>
                    ))
                  )}
                </div>

                <div className="p-3.5 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-sm space-y-2">
                  <div className="font-bold uppercase">
                    Gouvernance Copilot IA (Échantillonnage 5% &amp; Coût)
                  </div>
                  <div className="tabular-nums">
                    Tâches IA exécutées :{" "}
                    <strong>{data.stage2.aiGovernance.totalJobs}</strong> ·
                    Échantillonnées pour revue hebdomadaire (5%) :{" "}
                    <strong>{data.stage2.aiGovernance.sampledCount}</strong>
                  </div>
                  <div className="tabular-nums">
                    Coût mensuel / utilisateur actif :{" "}
                    <strong>
                      {formatEurCents(
                        data.stage2.aiGovernance.costCentsPerActiveUser
                      )}
                    </strong>{" "}
                    (seuil d&apos;alerte :{" "}
                    {formatEurCents(
                      data.stage2.aiGovernance.thresholdCentsPerActiveUser
                    )}
                    )
                  </div>
                  <StatusBadge
                    label={
                      data.stage2.aiGovernance.alertTriggered
                        ? "ALERTE BUDGET IA > 1,50 €"
                        : "BUDGET IA CONFORME (≤ 1,50 €)"
                    }
                    tone={
                      data.stage2.aiGovernance.alertTriggered
                        ? "danger"
                        : "success"
                    }
                  />
                </div>
              </div>
            )}
          </section>
        )}

      {/* Réconciliation & Grand Livre (CHART_V2 Architecture) */}
      {data.stage2 && showSection("recon_ledger") && (
        <section
          id="ops-sec-ledger"
          className="bg-white border border-[#1F2440]/20 p-4 sm:p-6 rounded-sm shadow-[0_1px_2px_rgba(31,36,64,0.04)] space-y-4 min-w-0 max-w-full"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <span className="font-mono text-xs uppercase text-[#E85D3D] font-semibold inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="break-words">
                  Architecture Grand Livre &amp; Plan Comptable Cible CHART_V2
                </span>
              </span>
              <h2 className="font-editorial text-xl sm:text-2xl mt-1 break-words">
                Équilibre Partie Double &amp; Référentiel des Comptes (
                <span className="break-all">
                  {data.stage2.ledgerChartVersion ?? "CHART_V1_STAGE1_MIRROR"}
                </span>
                )
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <StatusBadge
                label={
                  data.stage2.feeCollectionEnabled
                    ? "Collecte Frais: ACTIVE"
                    : "Collecte Frais: DÉSACTIVÉE (R0)"
                }
                tone="neutral"
              />
              <button
                type="button"
                onClick={() => setShowChartV2Drawer((v) => !v)}
                className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF6F0] border border-[#1F2440]/25 hover:border-[#1F2440] text-xs font-mono uppercase rounded-sm text-left"
              >
                <Layers className="w-3.5 h-3.5 text-[#E85D3D] shrink-0" aria-hidden="true" />
                <span>
                  {showChartV2Drawer
                    ? "Masquer CHART_V2 (11 comptes)"
                    : "Inspecter CHART_V2 (11 comptes)"}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono min-w-0">
            {stage1AccountsList.map((acc) => (
              <div
                key={acc.code}
                className="p-3.5 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm flex flex-wrap items-center justify-between gap-2 min-w-0"
              >
                <div className="min-w-0">
                  <div className="font-bold text-[#1F2440] break-all">
                    {acc.code}
                  </div>
                  <div className="text-[11px] text-[#6B7290] break-words">
                    {acc.nameFr}
                  </div>
                </div>
                <StatusBadge
                  label={`CHART_V1 · ${acc.normalSide}`}
                  tone="info"
                />
              </div>
            ))}
          </div>

          {showChartV2Drawer && (
            <div className="pt-3 border-t border-[#1F2440]/15 space-y-2.5 min-w-0">
              <div className="text-xs font-mono text-[#6B7290] break-words">
                Plan comptable cible{" "}
                <strong className="text-[#1F2440] break-all">
                  CHART_V2_PRODUCTION_DRAFT
                </strong>{" "}
                (soumis au sign-off Finance `D-FIN-001` avant bascule live) :
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs font-mono min-w-0">
                {productionAccountsList.map((acc) => (
                  <div
                    key={acc.code}
                    className="p-3 bg-[#FAF6F0]/70 border border-[#1F2440]/15 rounded-sm flex flex-wrap items-center justify-between gap-2 min-w-0"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#1F2440] break-all">
                        {acc.code}
                      </div>
                      <div className="text-[11px] text-[#6B7290] break-words">
                        {acc.nameFr}
                      </div>
                    </div>
                    <StatusBadge
                      label={acc.normalSide}
                      tone={acc.normalSide === "DEBIT" ? "info" : "neutral"}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* 1. Disputes & Human Resolution Console */}
      {showSection("overview_disputes") && (
        <section
          id="ops-sec-disputes"
          data-testid="ops-disputes-section"
          className="bg-white border border-[#1F2440]/20 p-4 sm:p-6 rounded-sm shadow-[0_1px_2px_rgba(31,36,64,0.04)] space-y-5 min-w-0 max-w-full"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <span className="font-mono text-xs uppercase text-[#E85D3D] font-semibold inline-flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Résolution Humaine des Litiges (Section 6.6)</span>
              </span>
              <h2 className="font-editorial text-2xl mt-1">
                Dossiers de litige ({data.disputes.length})
              </h2>
            </div>
            <span className="text-xs font-mono text-[#6B7290] tabular-nums">
              {openDisputesCount} ouvert(s) ·{" "}
              {data.disputes.length - openDisputesCount} clôturé(s)
            </span>
          </div>

          {data.disputes.length === 0 ? (
            <p className="text-xs font-mono text-[#6B7290]">
              Aucun litige enregistré.
            </p>
          ) : (
            <div className="space-y-5">
              {data.disputes.map((d) => {
                const selectedOutcome =
                  outcomeByDispute[d.id] ?? "SPLIT_REFUND_RELEASE";
                const isTerminal = ["RESOLVED", "CLOSED"].includes(d.status);
                const seq = sequestreById.get(d.sequestreId);
                const ms = milestoneById.get(d.milestoneId);
                const defaults = getDisputeDefaultSplitEuros(d.id);

                const currentRefundStr =
                  refundEurosByDispute[d.id] ?? defaults.refundStr;
                const currentReleaseStr =
                  releaseEurosByDispute[d.id] ?? defaults.releaseStr;
                const previewRefundCents = Math.round(
                  (Number(currentRefundStr) || 0) * 100
                );
                const previewReleaseCents = Math.round(
                  (Number(currentReleaseStr) || 0) * 100
                );
                const splitSumCents = previewRefundCents + previewReleaseCents;
                const splitBalanced =
                  !ms || splitSumCents === defaults.remainingSecuredCents;

                const closedExpanded = Boolean(expandedClosedDisputeIds[d.id]);

                return (
                  <div
                    key={d.id}
                    data-testid={`ops-dispute-card-${d.id}`}
                    className={`p-5 rounded-sm space-y-4 ${
                      isTerminal
                        ? "bg-[#FAF6F0]/70 border border-[#1F2440]/15"
                        : "bg-[#FAF6F0] border-2 border-[#1F2440]/30"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums text-xs font-bold uppercase px-2.5 py-0.5 bg-[#1F2440] text-white rounded-sm">
                          Litige #{d.id.slice(0, 8)}
                        </span>
                        <span
                          data-testid={`ops-dispute-status-${d.id}`}
                          className="font-mono text-xs uppercase px-2 py-0.5 bg-white border border-[#1F2440]/30 rounded-sm"
                        >
                          {d.status}
                        </span>
                        <span className="font-mono text-xs text-[#6B7290]">
                          Ouvert par : <strong>{d.openedByName}</strong> (
                          {d.openedByRole}) · État antérieur :{" "}
                          {d.priorMilestoneState}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {d.resolutionOutcome && (
                          <StatusBadge
                            label={`Décision : ${d.resolutionOutcome}`}
                            tone="success"
                          />
                        )}
                        {isTerminal && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedClosedDisputeIds((prev) => ({
                                ...prev,
                                [d.id]: !closedExpanded,
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono uppercase border border-[#1F2440]/20 bg-white rounded-sm"
                          >
                            <span>{closedExpanded ? "Réduire" : "Détails"}</span>
                            {closedExpanded ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Linked Séquestre & Milestone Principal Context */}
                    <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums bg-white/80 border border-[#E0D7C9] px-3.5 py-2 rounded-sm">
                      <span>
                        Mission :{" "}
                        <strong className="text-[#1F2440]">
                          {seq?.title ?? d.sequestreId}
                        </strong>
                      </span>
                      {ms && (
                        <>
                          <span>·</span>
                          <span>
                            Jalon {ms.orderIndex} ({ms.label})
                          </span>
                          <span>·</span>
                          <span>
                            Principal sécurisé sur jalon :{" "}
                            <strong className="text-[#E85D3D]">
                              {formatEurCents(defaults.remainingSecuredCents)}
                            </strong>
                          </span>
                        </>
                      )}
                    </div>

                    <div className="text-sm font-medium text-[#1F2440]">
                      Motif : {d.reason}
                    </div>

                    {(!isTerminal || closedExpanded) && (
                      <>
                        {d.evidenceNotesJson.length > 0 && (
                          <div className="text-xs font-mono text-[#6B7290] bg-white p-3 border border-[#1F2440]/10 rounded-sm">
                            <strong className="text-[#1F2440]">
                              Preuves contradictoires :
                            </strong>{" "}
                            {d.evidenceNotesJson.map((n) => n.text).join(" | ")}
                          </div>
                        )}

                        {d.resolutionExplanation && (
                          <div className="text-xs font-mono bg-emerald-950/5 border border-emerald-700/30 text-emerald-950 p-3 rounded-sm">
                            <strong>Motivation enregistrée :</strong>{" "}
                            {d.resolutionExplanation}
                          </div>
                        )}
                      </>
                    )}

                    {/* Active Dispute Resolution Console Drawer */}
                    {!isTerminal && (
                      <div className="p-4 sm:p-5 bg-white border border-[#1F2440]/25 rounded-sm space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs uppercase text-[#6B7290]">
                              Transitions d&apos;instruction :
                            </span>
                            <button
                              type="button"
                              data-testid={`ops-dispute-evidence-btn-${d.id}`}
                              disabled={busy}
                              onClick={() =>
                                handleTransitionDispute(d.id, "AWAITING_INFO")
                              }
                              className="tango-btn-press inline-flex items-center gap-1 px-3 py-1 border border-[#1F2440]/30 hover:bg-[#FAF6F0] text-xs font-mono uppercase rounded-sm disabled:opacity-60"
                            >
                              {pendingActionKey ===
                                `dispute_transition:${d.id}:AWAITING_INFO` && (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              )}
                              <span>Demander des preuves (AWAITING_INFO)</span>
                            </button>
                            <button
                              type="button"
                              data-testid={`ops-dispute-review-btn-${d.id}`}
                              disabled={busy}
                              onClick={() =>
                                handleTransitionDispute(d.id, "UNDER_REVIEW")
                              }
                              className="tango-btn-press inline-flex items-center gap-1 px-3 py-1 border border-[#1F2440]/30 hover:bg-[#FAF6F0] text-xs font-mono uppercase rounded-sm disabled:opacity-60"
                            >
                              {pendingActionKey ===
                                `dispute_transition:${d.id}:UNDER_REVIEW` && (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              )}
                              <span>Passer en revue (UNDER_REVIEW)</span>
                            </button>
                          </div>

                          {selectedOutcome === "SPLIT_REFUND_RELEASE" &&
                            defaults.remainingSecuredCents > 0 && (
                              <div className="flex items-center gap-1.5 text-[11px] font-mono">
                                <span className="text-[#6B7290]">Répartition :</span>
                                {(
                                  [
                                    ["50/50", 0.5],
                                    ["75% Client", 0.75],
                                    ["25% Client", 0.25],
                                  ] as const
                                ).map(([lbl, ratio]) => (
                                  <button
                                    key={lbl}
                                    type="button"
                                    onClick={() => {
                                      const refC = Math.round(
                                        defaults.remainingSecuredCents * ratio
                                      );
                                      const relC =
                                        defaults.remainingSecuredCents - refC;
                                      setRefundEurosByDispute((prev) => ({
                                        ...prev,
                                        [d.id]: formatCentsToEuroInput(refC),
                                      }));
                                      setReleaseEurosByDispute((prev) => ({
                                        ...prev,
                                        [d.id]: formatCentsToEuroInput(relC),
                                      }));
                                    }}
                                    className="px-2 py-0.5 bg-[#FAF6F0] hover:bg-[#1F2440] hover:text-white border border-[#1F2440]/20 rounded-sm transition-colors"
                                  >
                                    {lbl}
                                  </button>
                                ))}
                              </div>
                            )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-[#1F2440]/15">
                          <div>
                            <label className="block text-[11px] font-mono uppercase text-[#1F2440] mb-1">
                              Décision Humaine Opérations (5 issues)
                            </label>
                            <select
                              data-testid={`ops-dispute-outcome-select-${d.id}`}
                              value={selectedOutcome}
                              onChange={(e) =>
                                setOutcomeByDispute({
                                  ...outcomeByDispute,
                                  [d.id]: e.target.value as DisputeOutcome,
                                })
                              }
                              className="w-full px-3 py-2 border border-[#1F2440]/30 text-xs bg-white font-mono rounded-sm"
                            >
                              <option value="SPLIT_REFUND_RELEASE">
                                4. SPLIT_REFUND_RELEASE (Partage €)
                              </option>
                              <option value="RELEASE_PRINCIPAL">
                                2. RELEASE_PRINCIPAL (100% Freelance)
                              </option>
                              <option value="REFUND_ALL">
                                3. REFUND_ALL (100% Client)
                              </option>
                              <option value="RESUME_DELIVERY">
                                1. RESUME_DELIVERY (Reprise livraison)
                              </option>
                              <option value="CLOSE_WITHOUT_MOVEMENT">
                                5. CLOSE_WITHOUT_MOVEMENT (Clôture sans mvt)
                              </option>
                            </select>
                          </div>

                          {selectedOutcome === "SPLIT_REFUND_RELEASE" && (
                            <>
                              <div>
                                <label className="block text-[11px] font-mono uppercase text-[#1F2440] mb-1">
                                  Montant remboursé Client (€)
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  data-testid={`ops-split-refund-input-${d.id}`}
                                  value={currentRefundStr}
                                  onChange={(e) =>
                                    setRefundEurosByDispute({
                                      ...refundEurosByDispute,
                                      [d.id]: e.target.value,
                                    })
                                  }
                                  className="w-full px-3 py-2 border border-[#1F2440]/30 text-xs font-mono tabular-nums rounded-sm"
                                />
                              </div>
                              <div>
                                <label className="block text-[11px] font-mono uppercase text-[#1F2440] mb-1">
                                  Montant libéré Freelance (€)
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  data-testid={`ops-split-release-input-${d.id}`}
                                  value={currentReleaseStr}
                                  onChange={(e) =>
                                    setReleaseEurosByDispute({
                                      ...releaseEurosByDispute,
                                      [d.id]: e.target.value,
                                    })
                                  }
                                  className="w-full px-3 py-2 border border-[#1F2440]/30 text-xs font-mono tabular-nums rounded-sm"
                                />
                              </div>
                            </>
                          )}
                        </div>

                        {/* Live Ledger Consequence Preview */}
                        {selectedOutcome === "SPLIT_REFUND_RELEASE" && (
                          <div
                            className={`px-3.5 py-2 rounded-sm border text-xs font-mono tabular-nums flex flex-wrap items-center justify-between gap-2 ${
                              splitBalanced
                                ? "bg-emerald-950/5 border-emerald-700/30 text-emerald-950"
                                : "bg-[#E85D3D]/10 border-[#E85D3D]/50 text-[#9e2a10]"
                            }`}
                          >
                            <span>
                              Aperçu écritures : Remboursement Client{" "}
                              <strong>{formatEurCents(previewRefundCents)}</strong>{" "}
                              + Libération Freelance{" "}
                              <strong>{formatEurCents(previewReleaseCents)}</strong>
                            </span>
                            <span>
                              Somme : {formatEurCents(splitSumCents)} /{" "}
                              {formatEurCents(defaults.remainingSecuredCents)}{" "}
                              {splitBalanced ? "✓ Équilibré" : "⚠ Écart avec principal"}
                            </span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-mono uppercase text-[#1F2440] mb-1">
                              Motivation de la décision (visible par les parties)
                            </label>
                            <input
                              type="text"
                              data-testid={`ops-dispute-notes-input-${d.id}`}
                              value={
                                notesByDispute[d.id] ??
                                "Après examen des preuves contradictoires, décision arrêtée par l'équipe Opérations."
                              }
                              onChange={(e) =>
                                setNotesByDispute({
                                  ...notesByDispute,
                                  [d.id]: e.target.value,
                                })
                              }
                              className="w-full px-3 py-2 border border-[#1F2440]/30 text-xs rounded-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-mono uppercase text-[#1F2440] mb-1">
                              Note interne Opérations (Staff only)
                            </label>
                            <input
                              type="text"
                              value={
                                internalNotesByDispute[d.id] ??
                                (d.internalOpsNotesJson[0]?.note || "")
                              }
                              onChange={(e) =>
                                setInternalNotesByDispute({
                                  ...internalNotesByDispute,
                                  [d.id]: e.target.value,
                                })
                              }
                              className="w-full px-3 py-2 border border-[#1F2440]/30 text-xs rounded-sm"
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          data-testid={`ops-resolve-dispute-btn-${d.id}`}
                          disabled={busy}
                          onClick={() => handleResolveDispute(d.id)}
                          className="tango-btn-press inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 bg-[#E85D3D] hover:bg-[#d14e30] disabled:opacity-60 text-white text-xs font-mono uppercase rounded-sm transition-colors text-left break-words max-w-full"
                        >
                          {pendingActionKey === `resolve_dispute:${d.id}` ? (
                            <Loader2
                              className="w-3.5 h-3.5 animate-spin shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          )}
                          <span className="break-all sm:break-normal">
                            Exécuter la décision humaine ({selectedOutcome}) →
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 2. Webhooks, Outbox & PSP Instructions Inspection + Safe Retry */}
      {showSection("webhooks_outbox") && (
        <section
          id="ops-sec-webhooks"
          className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0 max-w-full"
        >
          <div className="bg-white border border-[#1F2440]/20 p-4 sm:p-6 rounded-sm shadow-[0_1px_2px_rgba(31,36,64,0.04)] space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-xs uppercase text-[#E85D3D] font-semibold inline-flex items-center gap-1.5">
                  <Webhook className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Inspection Webhooks PSP Simulés</span>
                </span>
                <h3 className="font-editorial text-xl">
                  Événements Webhook ({data.webhooks.length})
                </h3>
              </div>
              {data.stage2 && data.stage2.rejectedWebhooksCount > 0 && (
                <StatusBadge
                  label={`${data.stage2.rejectedWebhooksCount} rejeté(s) HMAC`}
                  tone="danger"
                />
              )}
            </div>

            <div className="divide-y divide-[#1F2440]/10 text-xs font-mono max-h-80 overflow-y-auto pr-1">
              {data.webhooks.map((wh) => (
                <div
                  key={wh.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{wh.eventType}</div>
                    <div className="text-[11px] text-[#6B7290] tabular-nums truncate">
                      ID: {wh.eventId} · Tentatives: {wh.attempts}
                    </div>
                    {wh.lastError && (
                      <div className="text-[11px] text-[#E85D3D] truncate">
                        {wh.lastError}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge
                      label={wh.processingStatus}
                      tone={
                        wh.processingStatus === "PROCESSED"
                          ? "success"
                          : wh.processingStatus === "DEAD_LETTER" ||
                              wh.processingStatus === "FAILED"
                            ? "danger"
                            : "warning"
                      }
                    />
                    <button
                      type="button"
                      data-testid={`ops-retry-webhook-${wh.id}`}
                      disabled={busy}
                      onClick={async () => {
                        const res = await callOpsApi(
                          {
                            action: "replay_webhook_inbox",
                            inboxId: wh.id,
                          },
                          `wh:${wh.id}`
                        );
                        if (res) {
                          const msg = `Webhook ${wh.eventId} rejoué avec sécurité d'idempotence.`;
                          setFeedback(msg);
                          toast.info("Webhook rejoué", msg);
                        }
                      }}
                      className="tango-btn-press inline-flex items-center gap-1 px-2.5 py-1 border border-[#1F2440]/30 hover:bg-[#FAF6F0] rounded-sm disabled:opacity-60"
                    >
                      {pendingActionKey === `wh:${wh.id}` ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      <span>Rejouer</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#1F2440]/20 p-4 sm:p-6 rounded-sm shadow-[0_1px_2px_rgba(31,36,64,0.04)] space-y-4 min-w-0">
            <div>
              <span className="font-mono text-xs uppercase text-[#E85D3D] font-semibold inline-flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Outbox Transactionnel &amp; Instructions PSP</span>
              </span>
              <h3 className="font-editorial text-xl">
                Événements Outbox ({data.outbox.length}) &amp; Instructions (
                {data.pspInstructions.length})
              </h3>
            </div>
            <div className="divide-y divide-[#1F2440]/10 text-xs font-mono max-h-80 overflow-y-auto pr-1">
              {data.pspInstructions.map((inst) => (
                <div
                  key={inst.id}
                  className="py-2.5 flex items-center justify-between gap-2 tabular-nums"
                >
                  <div>
                    <div className="font-bold">
                      PSP {inst.instructionType} ·{" "}
                      {formatEurCents(inst.amountCents)}
                    </div>
                    {inst.failureReason && (
                      <div className="text-[11px] text-[#E85D3D]">
                        {inst.failureReason}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      label={inst.status}
                      tone={
                        inst.status === "SUCCEEDED"
                          ? "success"
                          : inst.status === "FAILED"
                            ? "danger"
                            : "warning"
                      }
                    />
                    {inst.status === "FAILED" && (
                      <button
                        type="button"
                        data-testid={`ops-retry-instruction-${inst.id}`}
                        disabled={busy}
                        onClick={async () => {
                          const res = await callOpsApi(
                            {
                              action: "retry_instruction",
                              instructionId: inst.id,
                            },
                            `inst:${inst.id}`
                          );
                          if (res) {
                            const msg = "Instruction PSP relancée avec succès.";
                            setFeedback(msg);
                            toast.success("Instruction PSP relancée", msg);
                          }
                        }}
                        className="tango-btn-press inline-flex items-center gap-1 px-2.5 py-1 bg-[#1F2440] text-white rounded-sm disabled:opacity-60"
                      >
                        {pendingActionKey === `inst:${inst.id}` && (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        )}
                        <span>Relancer</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {data.outbox.map((evt) => (
                <div
                  key={evt.id}
                  className="py-2.5 flex items-center justify-between gap-2"
                >
                  <div>
                    <div>Outbox · {evt.eventType}</div>
                    <div className="text-[11px] text-[#6B7290] tabular-nums">
                      Tentatives : {evt.attempts}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge label={evt.status} tone="neutral" />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        const res = await callOpsApi(
                          {
                            action: "retry_outbox_event",
                            outboxId: evt.id,
                          },
                          `outbox:${evt.id}`
                        );
                        if (res) {
                          const msg = `Événement outbox ${evt.eventType} retraité.`;
                          setFeedback(msg);
                          toast.info("Outbox retraité", msg);
                        }
                      }}
                      className="tango-btn-press inline-flex items-center gap-1 px-2.5 py-1 border border-[#1F2440]/30 hover:bg-[#FAF6F0] rounded-sm disabled:opacity-60"
                    >
                      {pendingActionKey === `outbox:${evt.id}` && (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      )}
                      <span>Retry</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Dedicated AI Governance & Privileged Audit View */}
      {data.stage2 && showSection("ai_governance") && (
        <section
          id="ops-sec-ai"
          className="bg-white border border-[#1F2440]/20 p-4 sm:p-6 rounded-sm shadow-[0_1px_2px_rgba(31,36,64,0.04)] space-y-5 min-w-0 max-w-full"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <span className="font-mono text-xs uppercase text-[#E85D3D] font-semibold inline-flex items-center gap-1.5">
                <Bot className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="break-words">
                  Supervision Copilot IA · Plafond Budgétaire &amp; Revue Humaine 5 %
                </span>
              </span>
              <h2 className="font-editorial text-xl sm:text-2xl mt-1 break-words">
                Journal des Exécutions IA ({data.stage2.aiGovernance.totalJobs}) &amp; Audits Privilégiés ({data.stage2.privilegedAuditCount})
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                label={
                  effectiveAiKillSwitchActive
                    ? "KILL-SWITCH IA ACTIF"
                    : "IA SUPERVISÉE ACTIVE"
                }
                tone={effectiveAiKillSwitchActive ? "warning" : "success"}
              />
              <StatusBadge
                label={`${formatEurCents(data.stage2.aiGovernance.costCentsPerActiveUser)} / ${formatEurCents(data.stage2.aiGovernance.thresholdCentsPerActiveUser)} max`}
                tone={
                  data.stage2.aiGovernance.alertTriggered ? "danger" : "info"
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs font-mono">
            <div className="p-4 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-sm space-y-2.5">
              <div className="font-bold uppercase text-[#1F2440]">
                Dernières Tâches IA Asynchrones (Advisory-Only)
              </div>
              {!data.stage2.aiGovernance.jobs ||
              data.stage2.aiGovernance.jobs.length === 0 ? (
                <p className="text-[#6B7290]">
                  Aucune tâche IA asynchrone enregistrée dans la file Stage 2.
                </p>
              ) : (
                <div className="divide-y divide-[#1F2440]/10 max-h-56 overflow-y-auto">
                  {data.stage2.aiGovernance.jobs.map((job) => (
                    <div
                      key={job.id}
                      className="py-2 flex items-center justify-between gap-2 tabular-nums"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">
                          {job.jobKind} · {job.model}
                        </div>
                        <div className="text-[11px] text-[#6B7290]">
                          Tokens {job.tokensIn}/{job.tokensOut} · Coût{" "}
                          {formatEurCents(job.costEuroCents)}
                          {job.sampledForWeeklyReview ? " · [REVUE 5%]" : ""}
                        </div>
                      </div>
                      <StatusBadge
                        label={job.humanDecision ?? job.status}
                        tone={
                          job.humanDecision === "APPROVED"
                            ? "success"
                            : job.humanDecision === "REJECTED"
                              ? "danger"
                              : "info"
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-sm space-y-2.5">
              <div className="font-bold uppercase text-[#1F2440] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-800" />
                <span>Journal d&apos;Audit Privilégié Staff</span>
              </div>
              {!data.stage2.privilegedAudits ||
              data.stage2.privilegedAudits.length === 0 ? (
                <p className="text-[#6B7290]">
                  Aucune mutation privilégiée enregistrée dans cette session.
                </p>
              ) : (
                <div className="divide-y divide-[#1F2440]/10 max-h-56 overflow-y-auto">
                  {data.stage2.privilegedAudits.map((pa) => (
                    <div key={pa.id} className="py-2 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-[#1F2440]">
                          {pa.actionKind}
                        </strong>
                        <span className="text-[10px] px-1.5 py-0.5 bg-white border border-[#E0D7C9] rounded-sm">
                          {pa.authStrength}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#6B7290] leading-snug">
                        {pa.justification} ·{" "}
                        {formatDateTimeLocale(pa.createdAt)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 3. Users, Séquestres & Audit Log Lists */}
      {primaryView === "all" && (
        <section
          id="ops-sec-directory"
          className="grid grid-cols-1 lg:grid-cols-3 gap-6 min-w-0 max-w-full"
        >
          <div className="bg-white border border-[#1F2440]/20 p-4 sm:p-5 rounded-sm space-y-3 min-w-0">
            <h3 className="font-editorial text-xl">
              Utilisateurs ({data.users.length})
            </h3>
            <div className="divide-y divide-[#1F2440]/10 text-xs font-mono">
              {data.users.map((u) => (
                <div
                  key={u.id}
                  className="py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{u.displayName}</div>
                    <div className="text-[11px] text-[#6B7290] truncate">
                      {u.email}
                    </div>
                  </div>
                  <StatusBadge
                    label={`${u.role} · ${u.kycStatus}`}
                    tone="neutral"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#1F2440]/20 p-4 sm:p-5 rounded-sm space-y-3 min-w-0">
            <h3 className="font-editorial text-xl">
              Séquestres ({data.sequestres.length})
            </h3>
            <div className="divide-y divide-[#1F2440]/10 text-xs font-mono max-h-64 overflow-y-auto pr-1">
              {data.sequestres.map((s) => (
                <div
                  key={s.id}
                  className="py-2 flex items-center justify-between gap-2 tabular-nums"
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{s.title}</div>
                    <div className="text-[11px] text-[#6B7290]">
                      {formatEurCents(s.totalAmountCents)} · v{s.currentVersion}
                    </div>
                  </div>
                  <StatusBadge label={s.status} tone="info" />
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#1F2440]/20 p-4 sm:p-5 rounded-sm space-y-3 min-w-0">
            <h3 className="font-editorial text-xl">
              Journal d&apos;Audit ({data.audits.length})
            </h3>
            <div className="divide-y divide-[#1F2440]/10 text-xs font-mono max-h-64 overflow-y-auto pr-1">
              {data.audits.map((a) => (
                <div key={a.id} className="py-2 space-y-0.5 min-w-0">
                  <div className="text-[11px] text-[#E85D3D] tabular-nums break-words">
                    [{a.actorRole}] {a.action} ·{" "}
                    {formatDateTimeLocale(a.createdAt)}
                  </div>
                  <div className="leading-snug break-words">{a.summaryFr}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
