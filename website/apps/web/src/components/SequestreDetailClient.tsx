"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  History,
  Scale,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  BUNDLED_SAMPLE_CONTRACTS,
  generateStage2CommunicationDraft,
  runDesignAcceptanceAssistantBeta,
  type ContractRadarOutput,
  type DesignAcceptanceAssistantOutput,
  type DunningDraftOutput,
} from "@tango/ai";
import { SAMPLE_LEGAL_SOURCE_REGISTRY } from "@tango/config";
import type { TangoApplicationService } from "@tango/db";
import { formatDateTimeLocale, formatEurCents, StatusBadge } from "@tango/ui";
import {
  ConfirmDialog,
  CopyButton,
  InlineToastBanner,
  MilestoneStepper,
  useToast,
  type MilestoneStepItem,
} from "@/components/ui";

export type SequestreDetailData = Awaited<
  ReturnType<TangoApplicationService["getSequestreDetailForFreelancer"]>
>;

type SectionTab =
  | "ALL"
  | "MILESTONES"
  | "LEDGER"
  | "COPILOT"
  | "VERSIONS"
  | "AUDIT";

const ACCOUNT_HUMAN_LABEL_FR: Record<string, string> = {
  PSP_SAFEGUARDED_FUNDS_CONTROL: "Fonds cantonnés PSP (Contrôle miroir)",
  SEQUESTRE_PRINCIPAL_OBLIGATION: "Obligation sur principal en séquestre",
  PSP_SAFEGUARDED_PRINCIPAL_HOLD: "Fonds principaux cantonnés chez Lemonway (PSP agréé)",
  SEQUESTRE_PRINCIPAL_LIABILITY: "Engagement sur principal en séquestre",
  DEFERRED_CLIENT_FEE_LIABILITY: "Commission client cantonnée (non acquise avant libération)",
  PSP_PAYOUT_IN_TRANSIT: "Virement de libération en transit",
  PSP_REFUND_IN_TRANSIT: "Remboursement client en transit",
  TANGO_FEE_RECEIVABLE: "Créance commission Tango (Wallet SC)",
  TANGO_FEE_REVENUE_HT: "Commission Tango Séquestre acquise (4,9 % HT)",
  FR_VAT_COLLECTED_PAYABLE: "TVA collectée sur commission (20 %)",
  PSP_PROCESSING_FEE_EXPENSE: "Frais de traitement PSP observés",
  PSP_SETTLEMENT_CLEARING: "Compte de liaison règlement PSP",
  DISPUTE_CHARGEBACK_RETURN_SUSPENSE: "Compte d'attente impayés / rejets",
  RECONCILIATION_VARIANCE_SUSPENSE: "Compte d'attente écarts de rapprochement",
};

const ACCOUNT_HUMAN_LABEL_EN: Record<string, string> = {
  PSP_SAFEGUARDED_FUNDS_CONTROL: "PSP Safeguarded Funds (Mirror Control)",
  SEQUESTRE_PRINCIPAL_OBLIGATION: "Séquestre Principal Obligation",
  PSP_SAFEGUARDED_PRINCIPAL_HOLD: "Lemonway PSP Safeguarded Principal Hold",
  SEQUESTRE_PRINCIPAL_LIABILITY: "Séquestre Principal Liability",
  DEFERRED_CLIENT_FEE_LIABILITY: "Deferred Client Fee (Unearned Until Release)",
  PSP_PAYOUT_IN_TRANSIT: "PSP Payout in Transit",
  PSP_REFUND_IN_TRANSIT: "PSP Refund in Transit",
  TANGO_FEE_RECEIVABLE: "Tango Fee Receivable (SC Wallet)",
  TANGO_FEE_REVENUE_HT: "Tango Earned Fee Revenue (4.9% Excl. VAT)",
  FR_VAT_COLLECTED_PAYABLE: "French VAT Collected Payable (20%)",
  PSP_PROCESSING_FEE_EXPENSE: "Observed PSP Processing Fee Expense",
  PSP_SETTLEMENT_CLEARING: "PSP Settlement Clearing",
  DISPUTE_CHARGEBACK_RETURN_SUSPENSE: "Chargeback & Return Suspense",
  RECONCILIATION_VARIANCE_SUSPENSE: "Reconciliation Variance Suspense",
};

export function SequestreDetailClient({
  detail,
  demoClientToken,
  locale = "fr",
}: {
  detail: SequestreDetailData;
  demoClientToken: string | null;
  locale?: "fr" | "en";
}) {
  const router = useRouter();
  const toast = useToast();
  const isFr = locale !== "en";

  const seq = detail.sequestre;
  const client = detail.client;
  const milestones = detail.milestones;
  const balances = detail.balances;
  const ledgerTransactions = detail.ledgerTransactions;

  const [sectionTab, setSectionTab] = useState<SectionTab>("ALL");
  const [generatedClientLink, setGeneratedClientLink] = useState<string | null>(
    demoClientToken ? `/s/${demoClientToken}` : null
  );
  const [busy, setBusy] = useState(false);
  const [activeActionKey, setActiveActionKey] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Deliverable submission state per milestone
  const [activeDeliverableMsId, setActiveDeliverableMsId] = useState<
    string | null
  >(null);
  const [delivMessage, setDelivMessage] = useState(
    "Voici les livrables finaux et preuves de validation pour ce jalon (exports SVG/PDF, fichier Figma et planche contraste WCAG AA)."
  );
  const [delivLinkLabel, setDelivLinkLabel] = useState(
    "Livrable Figma / Démo"
  );
  const [delivLinkUrl, setDelivLinkUrl] = useState(
    "https://www.figma.com/file/tango-milestone-deliverable"
  );
  const [evidenceNote, setEvidenceNote] = useState(
    "Critère vérifié et documenté dans le livrable joint."
  );
  const [designBetaCheck, setDesignBetaCheck] =
    useState<DesignAcceptanceAssistantOutput | null>(null);

  // Optional Freelancer Dispute Modal state
  const [disputeTargetMsId, setDisputeTargetMsId] = useState<string | null>(
    null
  );
  const [disputeReason, setDisputeReason] = useState(
    "Demande d'arbitrage humain sur l'évaluation des critères d'acceptation du jalon."
  );

  // Re-versioning state
  const [showReversionForm, setShowReversionForm] = useState(false);
  const [revTitle, setRevTitle] = useState<string>(seq.title);
  const [revScope, setRevScope] = useState<string>(seq.deliverableScope);

  // Expandable ledger & version detail toggles
  const [expandedTxIds, setExpandedTxIds] = useState<Record<string, boolean>>(
    {}
  );
  const [expandedVersionIds, setExpandedVersionIds] = useState<
    Record<string, boolean>
  >({});

  // Contract Radar state
  const [selectedSampleId, setSelectedSampleId] = useState<string>(
    BUNDLED_SAMPLE_CONTRACTS[0]!.id
  );
  const [contractText, setContractText] = useState<string>(
    BUNDLED_SAMPLE_CONTRACTS[0]!.content
  );

  const radarActions = (detail.aiActions as Array<Record<string, unknown>>).filter(
    (a) => a.jobType === "CONTRACT_RADAR"
  );
  const dunningActions = (
    detail.aiActions as Array<Record<string, unknown>>
  ).filter((a) => a.jobType === "DUNNING_WRITER");

  const latestRadar = radarActions[0];
  const latestRadarOutput = (latestRadar?.outputJson ??
    null) as ContractRadarOutput | null;

  const latestDunning = dunningActions[0];
  const latestDunningId = latestDunning?.id ? String(latestDunning.id) : null;
  const latestDunningOutput = (latestDunning?.outputJson ??
    null) as DunningDraftOutput | null;
  const isLatestDunningDecided = Boolean(latestDunning?.humanDecision);

  // Dunning Writer state
  const [dunningTone, setDunningTone] = useState<
    "WARM" | "CALM_PROFESSIONAL" | "FIRM"
  >("CALM_PROFESSIONAL");
  const [dunningStep, setDunningStep] = useState<
    "FUNDING_NUDGE" | "RELANCE_AMIABLE" | "RAPPEL_FERME"
  >("FUNDING_NUDGE");
  const [editedSubject, setEditedSubject] = useState(
    latestDunningOutput?.subject ?? ""
  );
  const [editedBody, setEditedBody] = useState(
    latestDunningOutput?.bodyText ?? ""
  );
  const [showStatutoryPreview, setShowStatutoryPreview] = useState(false);

  // Sync editable subject & body cleanly whenever a new dunning draft ID arrives
  useEffect(() => {
    if (latestDunningOutput) {
      setEditedSubject(latestDunningOutput.subject);
      setEditedBody(latestDunningOutput.bodyText);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestDunningId]);

  const legalSourceMap = useMemo(
    () => new Map(SAMPLE_LEGAL_SOURCE_REGISTRY.map((s) => [s.id, s])),
    []
  );

  const isBundledSampleMatch = useMemo(
    () =>
      BUNDLED_SAMPLE_CONTRACTS.some(
        (c) => c.content.trim() === contractText.trim()
      ),
    [contractText]
  );

  const callAction = async (
    payload: Record<string, unknown>,
    actionKey = String(payload.action ?? "action")
  ) => {
    setBusy(true);
    setActiveActionKey(actionKey);
    setErrorBanner(null);
    setFeedbackBanner(null);
    try {
      const res = await fetch(`/api/app/sequestres/${seq.id}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok || !data.ok) {
        const errMsg = String(data.error ?? "Erreur lors de l'action");
        setErrorBanner(errMsg);
        toast.error(isFr ? "Action refusée" : "Action failed", errMsg);
        return null;
      }
      router.refresh();
      return data;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Erreur réseau";
      setErrorBanner(errMsg);
      toast.error(isFr ? "Erreur réseau" : "Network error", errMsg);
      return null;
    } finally {
      setBusy(false);
      setActiveActionKey(null);
    }
  };

  const handleSendToClient = async () => {
    const res = await callAction({ action: "send_to_client" }, "send_to_client");
    if (res && typeof res.clientLinkPath === "string") {
      setGeneratedClientLink(res.clientLinkPath);
      const msg = isFr
        ? "Lien d'invitation client sécurisé généré et envoyé au catcher d'e-mails local."
        : "Secure guest client link generated and dispatched to the local email catcher.";
      setFeedbackBanner(msg);
      toast.success(
        isFr ? "Lien client prêt à partager" : "Client link ready to share",
        res.clientLinkPath
      );
    }
  };

  const handleSubmitDeliverable = async (
    ms: (typeof milestones)[number],
    isDraft = false
  ) => {
    const res = await callAction(
      {
        action: "submit_deliverable",
        milestoneId: ms.id,
        message: delivMessage,
        isDraft,
        checklistEvidence: ms.acceptanceCriteriaJson.map((c) => ({
          criterion: c,
          met: true,
          evidenceNote,
        })),
        externalLinks: delivLinkUrl
          ? [{ label: delivLinkLabel || "Livrable", url: delivLinkUrl }]
          : [],
        uploadedFiles: [
          {
            filename: `Livrable_Jalon_${ms.orderIndex}.txt`,
            mimeType: "text/plain",
            contentBase64: btoa(
              unescape(
                encodeURIComponent(
                  `Tango Deliverable Evidence - Milestone ${ms.orderIndex}: ${ms.label}`
                )
              )
            ),
          },
        ],
      },
      `submit_deliverable_${ms.orderIndex}`
    );
    if (res) {
      setActiveDeliverableMsId(null);
      setDesignBetaCheck(null);
      const msg = isDraft
        ? isFr
          ? "Brouillon de livrable enregistré."
          : "Deliverable draft saved."
        : isFr
          ? `Livrable soumis pour le Jalon ${ms.orderIndex}. Le client peut maintenant l'approuver.`
          : `Deliverable submitted for Milestone ${ms.orderIndex}. Ready for client approval.`;
      setFeedbackBanner(msg);
      toast.success(
        isDraft
          ? isFr
            ? "Brouillon enregistré"
            : "Draft saved"
          : isFr
            ? `Jalon ${ms.orderIndex} soumis au client`
            : `Milestone ${ms.orderIndex} submitted`
      );
    }
  };

  const handleRunDesignPreFlight = (ms: (typeof milestones)[number]) => {
    try {
      const check = runDesignAcceptanceAssistantBeta({
        databaseJobId: `ui-design-beta-${ms.id}-${Date.now()}`,
        vertical: "DESIGN",
        milestoneCriteria: ms.acceptanceCriteriaJson,
        deliverableSummary: `${delivMessage}\n${evidenceNote}`,
        submittedFilenames: [`Livrable_Jalon_${ms.orderIndex}.svg`],
        externalUrls: delivLinkUrl ? [delivLinkUrl] : [],
      });
      setDesignBetaCheck(check);
    } catch (err) {
      toast.warning(
        isFr ? "Vérification bêta indisponible" : "Beta check unavailable",
        err instanceof Error ? err.message : undefined
      );
    }
  };

  const handleReviseAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setActiveActionKey("revise_agreement");
    setErrorBanner(null);
    setFeedbackBanner(null);
    try {
      const res = await fetch("/api/app/sequestres", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sequestreId: seq.id,
          clientId: seq.clientId,
          title: revTitle,
          description: seq.description,
          deliverableScope: revScope,
          totalAmountCents: seq.totalAmountCents,
          fundingMode: seq.fundingMode,
          depositBps: seq.depositBps,
          feeBearer: seq.feeBearer,
          milestones: milestones.map((m) => ({
            label: m.label,
            description: m.description,
            amountCents: m.amountCents,
            dueRule: m.dueRule,
            dueDate: m.dueDate,
            acceptanceCriteria: m.acceptanceCriteriaJson,
          })),
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        newVersionNumber?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        const errMsg = data.error ?? "Impossible de réviser l'accord";
        setErrorBanner(errMsg);
        toast.error(isFr ? "Révision refusée" : "Revision failed", errMsg);
      } else {
        setShowReversionForm(false);
        const msg = isFr
          ? `Nouvelle version v${data.newVersionNumber} créée. Une nouvelle acceptation client est requise.`
          : `New immutable version v${data.newVersionNumber} created. Client re-acceptance is required.`;
        setFeedbackBanner(msg);
        toast.success(`Version v${data.newVersionNumber}`, msg);
        router.refresh();
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Erreur réseau";
      setErrorBanner(errMsg);
      toast.error(isFr ? "Erreur réseau" : "Network error", errMsg);
    } finally {
      setBusy(false);
      setActiveActionKey(null);
    }
  };

  const handleConfirmOpenDispute = async () => {
    if (!disputeTargetMsId) return;
    const res = await callAction(
      {
        action: "open_dispute",
        milestoneId: disputeTargetMsId,
        reason: disputeReason.trim(),
      },
      "open_dispute"
    );
    if (res) {
      setDisputeTargetMsId(null);
      const msg = isFr
        ? "Litige ouvert et transmis à l'équipe Opérations (/ops). Le jalon concerné est gelé."
        : "Dispute opened and escalated to Operations (/ops). Milestone funds are frozen.";
      setFeedbackBanner(msg);
      toast.warning(isFr ? "Litige ouvert" : "Dispute opened", msg);
    }
  };

  // Agreement Lifecycle Stepper derivation
  const acceptedCurrent = seq.acceptedVersion === seq.currentVersion;
  const anySubmittedOrReleased = milestones.some(
    (m) =>
      m.status === "SUBMITTED" ||
      m.status === "CHANGES_REQUESTED" ||
      m.status === "APPROVED" ||
      m.status === "RELEASED"
  );
  const allReleased =
    milestones.length > 0 && milestones.every((m) => m.status === "RELEASED");
  const anyChangesRequested = milestones.some(
    (m) => m.status === "CHANGES_REQUESTED"
  );

  const lifecycleSteps: MilestoneStepItem[] = [
    {
      id: "draft",
      label: isFr ? "Accord immuable" : "Immutable Agreement",
      sublabel: isFr
        ? `Instantané SHA-256 figé`
        : `SHA-256 snapshot locked`,
      meta: `v${seq.currentVersion}`,
      status: "completed",
    },
    {
      id: "acceptance",
      label: isFr ? "Acceptation client" : "Client Acceptance",
      sublabel: acceptedCurrent
        ? isFr
          ? `Version v${seq.acceptedVersion} signée`
          : `Version v${seq.acceptedVersion} accepted`
        : seq.status === "DRAFT"
          ? isFr
            ? "Lien client à générer"
            : "Generate guest link"
          : isFr
            ? `Attente signature v${seq.currentVersion}`
            : `Awaiting v${seq.currentVersion} sign-off`,
      meta: acceptedCurrent ? "✓" : isFr ? "En attente" : "Pending",
      status: acceptedCurrent
        ? "completed"
        : seq.acceptedVersion && seq.acceptedVersion < seq.currentVersion
          ? "warning"
          : "current",
    },
    {
      id: "funding",
      label: isFr ? "Provisionnement" : "Escrow Funding",
      sublabel:
        detail.fundingProjection === "FULLY_FUNDED"
          ? isFr
            ? "100 % des jalons financés"
            : "100% funded"
          : detail.fundingProjection === "PARTIALLY_FUNDED"
            ? isFr
              ? "Acompte initial sécurisé"
              : "Initial tranche funded"
            : isFr
              ? "Aucun fonds versé"
              : "Unfunded",
      meta: formatEurCents(balances.cumulativeFundedCents, locale),
      status:
        detail.fundingProjection === "FULLY_FUNDED"
          ? "completed"
          : detail.fundingProjection === "PARTIALLY_FUNDED"
            ? "completed"
            : acceptedCurrent
              ? "current"
              : "upcoming",
    },
    {
      id: "deliverables",
      label: isFr ? "Livrables & Revue" : "Deliverables & Review",
      sublabel: detail.isDisputed
        ? isFr
          ? "Médiation humaine /ops"
          : "Human mediation /ops"
        : anyChangesRequested
          ? isFr
            ? "Révision demandée"
            : "Changes requested"
          : allReleased
            ? isFr
              ? "Tous les jalons validés"
              : "All milestones approved"
            : isFr
              ? "Soumission & recette binaire"
              : "Submission & binary review",
      meta: `${milestones.filter((m) => m.status === "RELEASED").length}/${milestones.length}`,
      status: detail.isDisputed
        ? "danger"
        : anyChangesRequested
          ? "warning"
          : allReleased
            ? "completed"
            : anySubmittedOrReleased || balances.securedPrincipalCents > 0
              ? "current"
              : "upcoming",
    },
    {
      id: "completion",
      label: isFr ? "Déblocage & Clôture" : "Release & Closure",
      sublabel:
        seq.status === "COMPLETED"
          ? isFr
            ? "Mission soldée avec succès"
            : "Agreement completed"
          : seq.status === "REFUNDED"
            ? isFr
              ? "Fonds remboursés"
              : "Refunded"
            : isFr
              ? "Libération sur approbation"
              : "Released upon approval",
      meta: formatEurCents(balances.releasedPrincipalCents, locale),
      status:
        seq.status === "COMPLETED"
          ? "completed"
          : seq.status === "REFUNDED"
            ? "warning"
            : "upcoming",
    },
  ];

  // Ledger total debit / credit equilibrium computation
  const ledgerSummary = useMemo(() => {
    let totalDebitCents = 0;
    let totalCreditCents = 0;
    for (const tx of ledgerTransactions) {
      for (const e of tx.entries) {
        if (e.direction === "DEBIT") totalDebitCents += e.amountCents;
        else totalCreditCents += e.amountCents;
      }
    }
    return { totalDebitCents, totalCreditCents };
  }, [ledgerTransactions]);

  // Deterministic edit-guard preview for Dunning Writer
  const targetMilestone = milestones[0];
  const expectedDunningAmountCents =
    detail.nextFundingRequest?.amountCents ?? targetMilestone?.amountCents ?? 0;
  const expectedAmountFormatted = formatEurCents(
    expectedDunningAmountCents,
    locale
  );
  const editPreservesAmount = useMemo(() => {
    if (!editedBody) return true;
    const norm = (s: string) => s.replace(/[\u00A0\u202F]/g, " ");
    return norm(editedBody).includes(norm(expectedAmountFormatted));
  }, [editedBody, expectedAmountFormatted]);

  const statutoryPreview = useMemo(() => {
    if (!showStatutoryPreview || !targetMilestone) return null;
    try {
      return generateStage2CommunicationDraft({
        databaseJobId: `preview-l441-${seq.id}`,
        templateKind: "MISE_EN_DEMEURE_DRAFT",
        freelancerName: detail.freelancer?.displayName ?? "Freelance",
        clientName: client?.name ?? "Client",
        clientCompany: client?.companyName ?? "Société",
        projectTitle: seq.title,
        milestoneLabel: targetMilestone.label,
        principalDueCents: Math.max(100, expectedDunningAmountCents),
        dueDateIso: targetMilestone.dueDate ?? "2026-11-25",
        calculationDateIso: "2026-12-15",
        locale,
      });
    } catch {
      return null;
    }
  }, [
    showStatutoryPreview,
    targetMilestone,
    seq.id,
    seq.title,
    detail.freelancer?.displayName,
    client?.name,
    client?.companyName,
    expectedDunningAmountCents,
    locale,
  ]);

  const showSection = (target: Exclude<SectionTab, "ALL">) =>
    sectionTab === "ALL" || sectionTab === target;

  return (
    <div className="space-y-7">
      {/* Top Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#6B7290]">
        <Link
          href="/app/sequestres"
          className="inline-flex items-center gap-1.5 hover:text-[#1F2440] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {isFr ? "Tous mes séquestres" : "All séquestre agreements"}
          </span>
        </Link>
        <span className="tabular-nums">
          ID : {seq.id} ·{" "}
          {isFr ? "Tarif fixe 4,9 % HT / jalon" : "Flat 4.9% HT / milestone"}
        </span>
      </div>

      {/* Header, Lifecycle Stepper & Tactile Client Link Bar */}
      <div className="tango-bento-card p-6 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                label={seq.status}
                tone={
                  seq.status === "COMPLETED"
                    ? "success"
                    : seq.status === "ACTIVE"
                      ? "navy"
                      : "neutral"
                }
              />
              <StatusBadge
                label={detail.fundingProjection}
                tone={
                  detail.fundingProjection === "FULLY_FUNDED"
                    ? "success"
                    : detail.fundingProjection === "PARTIALLY_FUNDED"
                      ? "warning"
                      : "neutral"
                }
              />
              {detail.isDisputed && (
                <StatusBadge label="DISPUTED" tone="danger" />
              )}
              <span className="font-mono tabular-nums text-xs text-[#6B7290]">
                {isFr ? "Version courante :" : "Current version:"} v
                {seq.currentVersion}{" "}
                {seq.acceptedVersion
                  ? isFr
                    ? `(Acceptée : v${seq.acceptedVersion})`
                    : `(Accepted: v${seq.acceptedVersion})`
                  : isFr
                    ? "(En attente d'acceptation client)"
                    : "(Awaiting client acceptance)"}
              </span>
            </div>

            <h1 className="font-editorial text-3xl sm:text-4xl text-[#1F2440]">
              {seq.title}
            </h1>

            <p className="text-xs sm:text-sm text-[#6B7290]">
              Client :{" "}
              <strong className="text-[#1F2440]">{client?.companyName}</strong>{" "}
              ({client?.name} ·{" "}
              <span className="font-mono">{client?.email}</span>) ·{" "}
              {isFr ? "Mode :" : "Schedule:"}{" "}
              <strong className="text-[#1F2440]">
                {seq.fundingMode === "ACOMPTE_30"
                  ? isFr
                    ? "Acompte 30 % + rechargements par jalon"
                    : "30% deposit + milestone top-ups"
                  : isFr
                    ? "Financement intégral 100 %"
                    : "100% upfront funding"}
              </strong>{" "}
              ·{" "}
              <strong className="font-mono tabular-nums text-[#1F2440]">
                {formatEurCents(seq.totalAmountCents, locale)}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="send-client-link-btn"
              disabled={busy}
              onClick={handleSendToClient}
              className="tango-btn-coral inline-flex items-center gap-2 px-5 py-2.5 disabled:opacity-50 text-xs font-mono uppercase tracking-wider rounded-full"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {activeActionKey === "send_to_client"
                  ? isFr
                    ? "Génération du lien..."
                    : "Generating link..."
                  : seq.status === "DRAFT"
                    ? isFr
                      ? "Envoyer au client & Générer le lien →"
                      : "Send to client & Generate link →"
                    : isFr
                      ? "Régénérer un lien client →"
                      : "Regenerate client link →"}
              </span>
            </button>

            {balances.cumulativeFundedCents === 0 && (
              <button
                type="button"
                data-testid="toggle-reversion-btn"
                disabled={busy}
                onClick={() => setShowReversionForm(!showReversionForm)}
                className="tango-btn-press px-4 py-2.5 text-xs font-mono border border-[#141833]/25 hover:border-[#141833] hover:bg-[#FFF6ED] rounded-full"
              >
                {isFr
                  ? `Modifier le périmètre (v${seq.currentVersion + 1})`
                  : `Revise scope (v${seq.currentVersion + 1})`}
              </button>
            )}
          </div>
        </div>

        {/* Agreement Lifecycle Progress Stepper */}
        <div className="pt-2 border-t border-[#1F2440]/10">
          <MilestoneStepper
            steps={lifecycleSteps}
            size="sm"
            ariaLabel={
              isFr
                ? "Progression du cycle de vie du séquestre"
                : "Séquestre lifecycle progress"
            }
          />
        </div>

        {/* Tactile Copy Client Link Vault Bar */}
        {generatedClientLink && (
          <div
            data-testid="client-guest-link-box"
            className="tango-aurora-card p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#F2B880] font-semibold">
                  {isFr
                    ? "Lien d'accès invité client (Jeton haché HMAC-SHA256 · Sans compte requis)"
                    : "Guest Client Workspace Link (HMAC-SHA256 hashed · Zero account required)"}
                </span>
              </div>
              <code
                data-testid="client-guest-link-value"
                className="block text-xs font-mono text-white bg-white/10 px-2.5 py-1.5 rounded-xl break-all"
              >
                {generatedClientLink}
              </code>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <CopyButton
                value={generatedClientLink}
                resolveOrigin={true}
                variant="coral"
                size="md"
                locale={locale}
                label={isFr ? "Copier le lien client" : "Copy client link"}
                copiedLabel={isFr ? "Lien copié !" : "Link copied!"}
                data-testid="copy-client-guest-link-btn"
              />
              <Link
                href={generatedClientLink}
                data-testid="open-client-guest-link"
                className="tango-btn-press px-3.5 py-2 bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-mono uppercase tracking-wider rounded-xl"
              >
                {isFr ? "Ouvrir la vue Client Invité" : "Open Guest View"}
              </Link>
              <a
                href={generatedClientLink}
                target="_blank"
                rel="noopener noreferrer"
                className="tango-btn-press inline-flex items-center gap-1.5 px-3.5 py-2 bg-transparent hover:bg-white/10 border border-[#F2B880]/50 text-[#F2B880] text-xs font-mono uppercase tracking-wider rounded-xl"
              >
                <span>{isFr ? "Nouvel onglet" : "New tab"}</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        )}

        {errorBanner && (
          <InlineToastBanner
            tone="error"
            message={errorBanner}
            onDismiss={() => setErrorBanner(null)}
          />
        )}

        {feedbackBanner && (
          <InlineToastBanner
            tone="success"
            data-testid="sequestre-feedback-banner"
            message={feedbackBanner}
            onDismiss={() => setFeedbackBanner(null)}
          />
        )}

        {showReversionForm && (
          <form
            onSubmit={handleReviseAgreement}
            data-testid="reversion-form"
            className="p-4 bg-[#FAF6F0] border border-[#1F2440]/25 rounded-xl space-y-3"
          >
            <div className="font-mono text-xs uppercase text-[#E85D3D] font-semibold">
              {isFr
                ? `Créer une nouvelle version immuable (v${seq.currentVersion + 1}) — Invalide l'acceptation précédente et requiert une re-signature client`
                : `Create immutable version v${seq.currentVersion + 1} — Invalidates prior acceptance and requires client re-acceptance`}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                  {isFr ? "Titre mis à jour *" : "Updated title *"}
                </label>
                <input
                  type="text"
                  required
                  data-testid="reversion-title-input"
                  value={revTitle}
                  onChange={(e) => setRevTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#1F2440]/30 text-sm rounded-xl"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                  {isFr
                    ? "Périmètre des livrables révisé *"
                    : "Revised deliverable scope *"}
                </label>
                <input
                  type="text"
                  required
                  data-testid="reversion-scope-input"
                  value={revScope}
                  onChange={(e) => setRevScope(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[#1F2440]/30 text-sm rounded-xl"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busy}
                data-testid="reversion-submit-btn"
                className="tango-btn-press px-4 py-2 bg-[#1F2440] hover:bg-[#E85D3D] disabled:opacity-50 text-white text-xs font-mono uppercase rounded-xl"
              >
                {activeActionKey === "revise_agreement"
                  ? isFr
                    ? "Publication..."
                    : "Publishing..."
                  : isFr
                    ? `Publier la version v${seq.currentVersion + 1}`
                    : `Publish version v${seq.currentVersion + 1}`}
              </button>
              <button
                type="button"
                onClick={() => setShowReversionForm(false)}
                className="px-3 py-2 text-xs font-mono border border-[#1F2440]/25 rounded-xl bg-white"
              >
                {isFr ? "Annuler" : "Cancel"}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Next Funding Callout */}
      {detail.nextFundingRequest && (
        <div
          data-testid="next-funding-callout"
          className="bg-[#FAF6F0] border-l-4 border-l-[#E85D3D] p-4 border border-[#1F2440]/15 rounded-xl flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="font-mono text-xs uppercase text-[#E85D3D] font-semibold">
              {isFr
                ? `Prochain appel de fonds client attendu (${detail.nextFundingRequest.type})`
                : `Next expected client funding tranche (${detail.nextFundingRequest.type})`}
            </div>
            <p className="text-sm text-[#1F2440]">
              {isFr
                ? detail.nextFundingRequest.explanationFr
                : detail.nextFundingRequest.explanationEn}
            </p>
          </div>
          <div className="font-mono tabular-nums text-xl font-bold text-[#1F2440]">
            {formatEurCents(detail.nextFundingRequest.amountCents, locale)}
          </div>
        </div>
      )}

      {/* 4 Derived Ledger Balances */}
      <section
        aria-label={
          isFr
            ? "Soldes dérivés du grand livre"
            : "Derived double-entry ledger balances"
        }
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="tango-aurora-card p-4">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#FFB067]">
            {isFr ? "Principal sécurisé" : "Protected Principal"}
          </div>
          <div
            data-testid="sequestre-secured-principal"
            className="font-mono tabular-nums text-xl sm:text-2xl font-bold mt-1 text-white"
          >
            {formatEurCents(balances.securedPrincipalCents, locale)}
          </div>
        </div>
        <div className="tango-bento-card p-4">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#5E6687]">
            {isFr ? "Principal libérable" : "Releasable Principal"}
          </div>
          <div
            data-testid="sequestre-releasable-principal"
            className="font-mono tabular-nums text-xl sm:text-2xl font-bold mt-1 text-[#141833]"
          >
            {formatEurCents(balances.releasablePrincipalCents, locale)}
          </div>
        </div>
        <div className="tango-bento-card p-4">
          <div className="font-mono text-[11px] uppercase tracking-wider text-emerald-700">
            {isFr ? "Principal libéré (Cumulé)" : "Released Principal"}
          </div>
          <div
            data-testid="sequestre-released-principal"
            className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-emerald-800 mt-1"
          >
            {formatEurCents(balances.releasedPrincipalCents, locale)}
          </div>
        </div>
        <div className="tango-bento-card p-4">
          <div className="font-mono text-[11px] uppercase tracking-wider text-[#5E6687]">
            {isFr ? "Principal remboursé (Cumulé)" : "Refunded Principal"}
          </div>
          <div
            data-testid="sequestre-refunded-principal"
            className="font-mono tabular-nums text-xl sm:text-2xl font-bold mt-1 text-[#141833]"
          >
            {formatEurCents(balances.refundedPrincipalCents, locale)}
          </div>
        </div>
      </section>

      {/* Sticky Section Filter Tabs (Default "ALL" keeps all E2E nodes mounted & visible!) */}
      <nav
        aria-label={isFr ? "Sections du dossier" : "Agreement sections"}
        className="sticky top-0 z-20 bg-[#FAF6F0]/95 backdrop-blur-sm py-2.5 border-y border-[#1F2440]/15 flex items-center gap-2 overflow-x-auto"
      >
        {(
          [
            {
              id: "ALL",
              label: isFr ? "Vue complète" : "All sections",
            },
            {
              id: "MILESTONES",
              label: isFr
                ? `Jalons & Livrables (${milestones.length})`
                : `Milestones (${milestones.length})`,
            },
            {
              id: "LEDGER",
              label: isFr
                ? `Grand livre (${ledgerTransactions.length})`
                : `Ledger (${ledgerTransactions.length})`,
            },
            {
              id: "COPILOT",
              label: isFr
                ? `Copilote IA (${detail.aiActions.length})`
                : `AI Copilot (${detail.aiActions.length})`,
            },
            {
              id: "VERSIONS",
              label: isFr
                ? `Versions & Factures (v${seq.currentVersion})`
                : `Versions & Invoices (v${seq.currentVersion})`,
            },
            {
              id: "AUDIT",
              label: isFr
                ? `Journal d'audit (${detail.auditLogs.length})`
                : `Audit log (${detail.auditLogs.length})`,
            },
          ] as Array<{ id: SectionTab; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSectionTab(tab.id)}
            className={`tango-btn-press px-3 py-1.5 text-xs font-mono whitespace-nowrap rounded-xl border transition-colors ${
              sectionTab === tab.id
                ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440]"
                : "bg-white text-[#1F2440] border-[#1F2440]/20 hover:border-[#1F2440]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* 1. Milestones & Deliverables Section */}
      {showSection("MILESTONES") && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-editorial text-2xl text-[#1F2440]">
              {isFr
                ? `Jalons, Protection de Financement & Livrables (${milestones.length})`
                : `Milestones, Funding Gate & Deliverables (${milestones.length})`}
            </h2>
            <span className="text-xs font-mono text-[#6B7290]">
              {isFr
                ? "Règle d'or : soumission déverrouillée uniquement à 100 % du financement du jalon"
                : "Golden rule: deliverable submission unlocks only once milestone is 100% funded"}
            </span>
          </div>

          <div className="space-y-4">
            {milestones.map((ms) => {
              const msDeliverables = detail.deliverables.filter(
                (d) => d.milestoneId === ms.id
              );
              const fundedPct = Math.min(
                100,
                Math.round((ms.fundedCents / Math.max(1, ms.amountCents)) * 100)
              );
              const canOpenDispute =
                !ms.isDisputed &&
                (ms.status === "FUNDED" ||
                  ms.status === "SUBMITTED" ||
                  ms.status === "CHANGES_REQUESTED");

              return (
                <div
                  key={ms.id}
                  data-testid={`milestone-card-${ms.orderIndex}`}
                  className="tango-bento-card p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums text-xs font-bold uppercase px-2 py-0.5 bg-[#FAF6F0] border border-[#E0D7C9] text-[#1F2440] rounded-xl">
                          {isFr ? `Jalon ${ms.orderIndex}` : `Milestone ${ms.orderIndex}`}
                        </span>
                        <StatusBadge
                          label={ms.status}
                          tone={
                            ms.status === "RELEASED"
                              ? "success"
                              : ms.status === "FUNDED" ||
                                  ms.status === "SUBMITTED"
                                ? "navy"
                                : ms.status === "CHANGES_REQUESTED"
                                  ? "warning"
                                  : "neutral"
                          }
                        />
                        {ms.isDisputed && (
                          <StatusBadge label="DISPUTED" tone="danger" />
                        )}
                        <span className="font-mono text-[11px] text-[#6B7290]">
                          {ms.dueRule}
                          {ms.dueDate ? ` · ${ms.dueDate}` : ""}
                        </span>
                      </div>
                      <h3 className="font-editorial text-xl sm:text-2xl text-[#1F2440]">
                        {ms.label}
                      </h3>
                      <p className="text-xs text-[#6B7290] leading-relaxed">
                        {ms.description}
                      </p>
                    </div>

                    <div className="text-right font-mono tabular-nums text-xs space-y-1 shrink-0">
                      <div className="text-lg sm:text-xl font-bold text-[#1F2440]">
                        {formatEurCents(ms.amountCents, locale)}
                      </div>
                      <div className="text-[#6B7290]">
                        {isFr ? "Financé :" : "Funded:"}{" "}
                        <strong className="text-[#1F2440]">
                          {formatEurCents(ms.fundedCents, locale)}
                        </strong>{" "}
                        · {isFr ? "Libéré :" : "Released:"}{" "}
                        <strong className="text-emerald-800">
                          {formatEurCents(ms.releasedCents, locale)}
                        </strong>
                        {ms.refundedCents > 0 && (
                          <>
                            {" "}
                            · {isFr ? "Remboursé :" : "Refunded:"}{" "}
                            <strong className="text-[#9e2a10]">
                              {formatEurCents(ms.refundedCents, locale)}
                            </strong>
                          </>
                        )}
                      </div>
                      <div className="w-40 ml-auto h-1.5 bg-[#FAF6F0] border border-[#1F2440]/10 rounded-full overflow-hidden">
                        <div
                          style={{ width: `${fundedPct}%` }}
                          className={`h-full ${
                            ms.status === "RELEASED"
                              ? "bg-emerald-600"
                              : ms.isDisputed
                                ? "bg-[#E85D3D]"
                                : "bg-[#1F2440]"
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  {ms.lastChangeRequestReason && (
                    <div
                      data-testid={`milestone-change-reason-${ms.orderIndex}`}
                      className="p-3.5 bg-[#F2B880]/25 border border-[#E85D3D]/50 rounded-xl text-xs font-mono text-[#1F2440]"
                    >
                      <strong>
                        {isFr
                          ? "Modifications demandées par le client :"
                          : "Revision requested by client:"}
                      </strong>{" "}
                      {ms.lastChangeRequestReason}
                    </div>
                  )}

                  <div className="bg-[#FAF6F0] p-3.5 border border-[#1F2440]/10 rounded-xl space-y-1.5">
                    <div className="font-mono text-[11px] uppercase text-[#6B7290]">
                      {isFr
                        ? "Critères d'acceptation binaires contractuels"
                        : "Contractual binary acceptance criteria"}
                    </div>
                    <ul className="space-y-1 text-xs text-[#1F2440]">
                      {ms.acceptanceCriteriaJson.map((crit, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2
                            className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                              ms.status === "RELEASED"
                                ? "text-emerald-700"
                                : "text-[#6B7290]"
                            }`}
                            aria-hidden="true"
                          />
                          <span>{crit}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Submitted Deliverables History */}
                  {msDeliverables.length > 0 && (
                    <div className="p-3.5 bg-white border border-[#E0D7C9] rounded-xl space-y-2">
                      <div className="font-mono text-[11px] uppercase text-[#6B7290]">
                        {isFr
                          ? `Dépôts enregistrés (${msDeliverables.length})`
                          : `Submitted packets (${msDeliverables.length})`}
                      </div>
                      <div className="space-y-2">
                        {msDeliverables.slice(0, 2).map((d) => (
                          <div
                            key={d.id}
                            className="text-xs flex flex-wrap items-center justify-between gap-2 bg-[#FAF6F0]/60 px-3 py-2 rounded-xl"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <p className="text-[#1F2440] font-medium truncate">
                                {d.message}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#6B7290]">
                                <span>
                                  {formatDateTimeLocale(d.submittedAt, locale)}
                                </span>
                                {d.isDraft && (
                                  <StatusBadge label="DRAFT" tone="neutral" />
                                )}
                                {d.externalLinksJson.map((lnk, li) => (
                                  <a
                                    key={li}
                                    href={lnk.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="underline text-[#E85D3D]"
                                  >
                                    {lnk.label} ↗
                                  </a>
                                ))}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Deliverable Submission & Dispute Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1F2440]/10">
                    {ms.deliverableGate.allowed ? (
                      <button
                        type="button"
                        data-testid={`open-deliverable-form-${ms.orderIndex}`}
                        onClick={() => {
                          setDesignBetaCheck(null);
                          setActiveDeliverableMsId(
                            activeDeliverableMsId === ms.id ? null : ms.id
                          );
                        }}
                        className="tango-btn-press px-4 py-2 bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] text-xs font-mono uppercase tracking-wider rounded-xl"
                      >
                        {ms.status === "CHANGES_REQUESTED"
                          ? isFr
                            ? "Soumettre une nouvelle version du livrable →"
                            : "Submit revised deliverable packet →"
                          : isFr
                            ? "Soumettre le livrable & la checklist →"
                            : "Submit deliverable & checklist →"}
                      </button>
                    ) : (
                      <div className="text-xs font-mono text-[#6B7290]">
                        {isFr
                          ? ms.deliverableGate.reasonFr
                          : ms.deliverableGate.reasonEn}
                      </div>
                    )}

                    {canOpenDispute && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDisputeTargetMsId(ms.id)}
                        className="text-xs font-mono text-[#6B7290] hover:text-[#9e2a10] underline"
                      >
                        {isFr
                          ? "Signaler un blocage / Ouvrir un litige"
                          : "Escalate / Open dispute"}
                      </button>
                    )}
                  </div>

                  {activeDeliverableMsId === ms.id && (
                    <div
                      data-testid={`deliverable-form-panel-${ms.orderIndex}`}
                      className="p-4 bg-[#FAF6F0] border border-[#1F2440]/25 rounded-xl space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-mono text-xs uppercase text-[#1F2440] font-semibold">
                          {isFr
                            ? `Checklist de pré-soumission & Preuves — ${ms.label}`
                            : `Pre-submission Checklist & Evidence — ${ms.label}`}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRunDesignPreFlight(ms)}
                          className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-1 bg-white border border-[#1F2440]/30 hover:border-[#1F2440] text-[11px] font-mono uppercase rounded-xl"
                        >
                          <Sparkles
                            className="w-3 h-3 text-[#E85D3D]"
                            aria-hidden="true"
                          />
                          <span>
                            {isFr
                              ? "Pré-contrôle IA Design (Bêta)"
                              : "AI Design Pre-flight (Beta)"}
                          </span>
                        </button>
                      </div>

                      {designBetaCheck && (
                        <div className="p-3 bg-white border border-[#1F2440]/20 rounded-xl space-y-2 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-[#1F2440]">
                              {isFr
                                ? "Assistant d'Acceptation Design (Bêta contrôlée · Consultatif)"
                                : "Design Acceptance Assistant (Controlled Beta · Advisory)"}
                            </span>
                            <StatusBadge
                              label={designBetaCheck.overallReadiness}
                              tone={
                                designBetaCheck.overallReadiness ===
                                "READY_FOR_CLIENT_PACKET"
                                  ? "success"
                                  : "warning"
                              }
                            />
                          </div>
                          <ul className="space-y-1 text-[11px]">
                            {designBetaCheck.checklistItems.map((ci, idx) => (
                              <li
                                key={idx}
                                className="flex items-start justify-between gap-2"
                              >
                                <span className="text-[#1F2440]">
                                  · {ci.criterion}
                                </span>
                                <span
                                  className={`font-mono shrink-0 ${
                                    ci.status === "MET"
                                      ? "text-emerald-800"
                                      : "text-[#E85D3D]"
                                  }`}
                                >
                                  {ci.status}
                                </span>
                              </li>
                            ))}
                          </ul>
                          <p className="text-[11px] font-mono text-[#6B7290]">
                            {isFr
                              ? "Indication pré-envoi uniquement : le déblocage des fonds requiert toujours la validation humaine du client."
                              : "Pre-flight advisory only: fund release always requires explicit human client sign-off."}
                          </p>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-mono text-[#6B7290] mb-1">
                          {isFr
                            ? "Message d'accompagnement pour le client *"
                            : "Handover message for client *"}
                        </label>
                        <textarea
                          rows={2}
                          data-testid={`deliverable-message-${ms.orderIndex}`}
                          value={delivMessage}
                          onChange={(e) => setDelivMessage(e.target.value)}
                          className="w-full px-3 py-2 bg-white border border-[#1F2440]/30 text-sm rounded-xl"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-mono text-[#6B7290] mb-1">
                            {isFr ? "Intitulé du lien" : "Link label"}
                          </label>
                          <input
                            type="text"
                            value={delivLinkLabel}
                            onChange={(e) => setDelivLinkLabel(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white border border-[#1F2440]/30 text-xs rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-mono text-[#6B7290] mb-1">
                            {isFr
                              ? "Lien externe (Figma, GitHub, Frame.io...)"
                              : "External link (Figma, GitHub...)"}
                          </label>
                          <input
                            type="url"
                            value={delivLinkUrl}
                            onChange={(e) => setDelivLinkUrl(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white border border-[#1F2440]/30 text-xs font-mono rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-mono text-[#6B7290] mb-1">
                            {isFr
                              ? "Note de preuve sur les critères"
                              : "Criteria evidence note"}
                          </label>
                          <input
                            type="text"
                            value={evidenceNote}
                            onChange={(e) => setEvidenceNote(e.target.value)}
                            className="w-full px-3 py-1.5 bg-white border border-[#1F2440]/30 text-xs rounded-xl"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          data-testid={`submit-deliverable-btn-${ms.orderIndex}`}
                          disabled={busy}
                          onClick={() => handleSubmitDeliverable(ms, false)}
                          className="tango-btn-press px-5 py-2 bg-[#1F2440] hover:bg-[#E85D3D] disabled:opacity-50 text-white text-xs font-mono uppercase tracking-wider rounded-xl"
                        >
                          {activeActionKey ===
                          `submit_deliverable_${ms.orderIndex}`
                            ? isFr
                              ? "Transmission en cours..."
                              : "Submitting..."
                            : isFr
                              ? "Confirmer la soumission officielle au client →"
                              : "Confirm official submission to client →"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSubmitDeliverable(ms, true)}
                          className="tango-btn-press px-3.5 py-2 bg-white border border-[#1F2440]/30 hover:border-[#1F2440] text-[#1F2440] text-xs font-mono uppercase rounded-xl"
                        >
                          {isFr ? "Enregistrer brouillon" : "Save draft"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 2. Double-Entry Balanced Ledger Section */}
      {showSection("LEDGER") && (
        <section
          aria-label="Écritures du grand livre à partie double"
          data-testid="ledger-journal-section"
          className="tango-bento-card p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
                {isFr
                  ? "Comptabilité Miroir Immuable (Partie Double)"
                  : "Immutable Double-Entry Mirror Ledger"}
              </span>
              <h2 className="font-editorial text-2xl mt-0.5 text-[#1F2440]">
                {isFr
                  ? `Grand livre des transactions confirmées (${ledgerTransactions.length})`
                  : `Confirmed Ledger Journal (${ledgerTransactions.length})`}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="text-xs font-mono tabular-nums text-[#6B7290] bg-[#FAF6F0] border border-[#E0D7C9] px-3 py-1 rounded-xl">
                Σ DEBIT{" "}
                <strong className="text-[#1F2440]">
                  {formatEurCents(ledgerSummary.totalDebitCents, locale)}
                </strong>{" "}
                = Σ CREDIT{" "}
                <strong className="text-[#1F2440]">
                  {formatEurCents(ledgerSummary.totalCreditCents, locale)}
                </strong>
              </div>
              <StatusBadge
                label={
                  balances.isBalanced
                    ? "ÉQUILIBRÉ (DÉBITS = CRÉDITS) ✓"
                    : "DÉSÉQUILIBRE DÉTECTÉ"
                }
                tone={balances.isBalanced ? "success" : "danger"}
              />
            </div>
          </div>

          {ledgerTransactions.length === 0 ? (
            <div className="p-6 bg-[#FAF6F0] border border-dashed border-[#1F2440]/20 rounded-xl text-xs font-mono text-[#6B7290]">
              {isFr
                ? "Aucune écriture enregistrée. Les paiements en attente ou échoués ne génèrent aucune écriture au grand livre."
                : "No posted journal entries yet. Pending or declined payment attempts never touch the double-entry ledger."}
            </div>
          ) : (
            <div className="space-y-3">
              {ledgerTransactions.map((tx) => {
                const expanded = Boolean(expandedTxIds[tx.id]);
                const debits = tx.entries.filter(
                  (e) => e.direction === "DEBIT"
                );
                const credits = tx.entries.filter(
                  (e) => e.direction === "CREDIT"
                );

                return (
                  <div
                    key={tx.id}
                    data-testid={`ledger-tx-${tx.transactionType}`}
                    className="p-4 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-xl text-xs font-mono space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1F2440]/10 pb-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 bg-[#1F2440] text-[#FAF6F0] rounded-xl font-bold">
                          {tx.transactionType}
                        </span>
                        <span className="text-[#1F2440] font-sans text-xs sm:text-sm font-medium">
                          {tx.description}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-[#6B7290]">
                        <span className="tabular-nums">
                          {formatDateTimeLocale(tx.createdAt, locale)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTxIds((prev) => ({
                              ...prev,
                              [tx.id]: !prev[tx.id],
                            }))
                          }
                          className="inline-flex items-center gap-1 underline text-[#1F2440] hover:text-[#E85D3D]"
                        >
                          <span>{expanded ? "Masquer" : "Métadonnées"}</span>
                          {expanded ? (
                            <ChevronUp className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <ChevronDown
                              className="w-3 h-3"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Pennylane-style DEBIT (left) / CREDIT (right) Columns */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      <div className="space-y-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-[#6B7290]">
                          DEBIT (Emploi / Contrôle)
                        </div>
                        {debits.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-2 bg-white px-3 py-2 border border-[#1F2440]/10 rounded-xl"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[#1F2440] truncate">
                                DEBIT · {entry.accountCode}
                              </div>
                              <div className="text-[10px] text-[#6B7290] truncate">
                                {isFr
                                  ? ACCOUNT_HUMAN_LABEL_FR[entry.accountCode]
                                  : ACCOUNT_HUMAN_LABEL_EN[entry.accountCode]}
                              </div>
                            </div>
                            <span className="font-bold tabular-nums text-[#1F2440] shrink-0">
                              {formatEurCents(entry.amountCents, locale)}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1.5">
                        <div className="text-[10px] uppercase tracking-wider text-[#6B7290]">
                          CREDIT (Ressource / Obligation)
                        </div>
                        {credits.map((entry) => (
                          <div
                            key={entry.id}
                            className="flex items-center justify-between gap-2 bg-white px-3 py-2 border border-[#1F2440]/10 rounded-xl"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[#1F2440] truncate">
                                CREDIT · {entry.accountCode}
                              </div>
                              <div className="text-[10px] text-[#6B7290] truncate">
                                {isFr
                                  ? ACCOUNT_HUMAN_LABEL_FR[entry.accountCode]
                                  : ACCOUNT_HUMAN_LABEL_EN[entry.accountCode]}
                              </div>
                            </div>
                            <span className="font-bold tabular-nums text-[#1F2440] shrink-0">
                              {formatEurCents(entry.amountCents, locale)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {expanded && (
                      <div className="pt-2 border-t border-[#1F2440]/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7290]">
                        <span>
                          Origine :{" "}
                          <strong className="text-[#1F2440]">
                            {tx.originType}:{tx.originId}
                          </strong>
                        </span>
                        <span>Tx ID : {tx.id}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 3. Copilot AI Section: Contract Radar & Deterministic Communications Engine */}
      {showSection("COPILOT") && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* 3A. Contract Radar (Advisory, Immediate View, Optional Feedback) */}
          <div
            data-testid="contract-radar-panel"
            className="tango-bento-card p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="font-mono text-xs uppercase text-[#E85D3D]">
                  {isFr
                    ? "Tango Copilot · JOB-2 (Consultatif)"
                    : "Tango Copilot · JOB-2 (Advisory)"}
                </span>
                <h2 className="font-editorial text-2xl text-[#1F2440] mt-0.5">
                  {isFr
                    ? "Contract Radar — Triage IA (ne constitue pas un conseil juridique)"
                    : "Contract Radar — AI Triage (not legal advice)"}
                </h2>
              </div>
              <StatusBadge label="Advisory" tone="warning" />
            </div>

            <div className="space-y-2.5">
              <label className="block text-xs font-mono uppercase text-[#6B7290]">
                {isFr
                  ? "Charger un contrat d'exemple ou coller vos clauses ci-dessous"
                  : "Load a sample contract or paste clauses below"}
              </label>
              <select
                data-testid="contract-radar-sample-select"
                value={selectedSampleId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedSampleId(id);
                  const found = BUNDLED_SAMPLE_CONTRACTS.find(
                    (c) => c.id === id
                  );
                  if (found) setContractText(found.content);
                }}
                className="w-full px-3 py-2 border border-[#1F2440]/30 text-xs bg-white rounded-xl"
              >
                {BUNDLED_SAMPLE_CONTRACTS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {isFr ? c.titleFr : c.titleEn}
                  </option>
                ))}
              </select>

              <textarea
                rows={4}
                data-testid="contract-radar-textarea"
                value={contractText}
                onChange={(e) => setContractText(e.target.value)}
                className="w-full px-3 py-2 border border-[#1F2440]/30 text-xs font-mono rounded-xl"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="run-contract-radar-btn"
                  disabled={busy}
                  onClick={() =>
                    callAction(
                      {
                        action: "run_contract_radar",
                        contractText,
                        isBundledSample: isBundledSampleMatch,
                      },
                      "run_contract_radar"
                    )
                  }
                  className="tango-btn-press px-4 py-2 bg-[#1F2440] hover:bg-[#E85D3D] disabled:opacity-50 text-white text-xs font-mono uppercase rounded-xl"
                >
                  {activeActionKey === "run_contract_radar"
                    ? isFr
                      ? "Analyse en cours..."
                      : "Analyzing clauses..."
                    : isFr
                      ? "Analyser les clauses (Affichage immédiat sans blocage) →"
                      : "Analyze clauses (Immediate advisory view) →"}
                </button>
                <span className="text-[11px] font-mono text-[#6B7290]">
                  {isBundledSampleMatch
                    ? isFr
                      ? "Contrat d'exemple bundlé ✓"
                      : "Bundled sample ✓"
                    : isFr
                      ? "Texte modifié"
                      : "Edited text"}
                </span>
              </div>
            </div>

            {latestRadarOutput && (
              <div
                data-testid="contract-radar-results"
                className="space-y-3 pt-3 border-t border-[#1F2440]/15"
              >
                <div className="p-3.5 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-xl text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#1F2440]">
                      {isFr ? "Risque global :" : "Overall risk:"}{" "}
                      {latestRadarOutput.overallRisk} ·{" "}
                      {latestRadarOutput.flags.length}{" "}
                      {isFr ? "clause(s) signalée(s)" : "flagged clause(s)"}
                    </span>
                    <StatusBadge
                      label={latestRadarOutput.overallRisk}
                      tone={
                        latestRadarOutput.overallRisk === "HIGH"
                          ? "danger"
                          : latestRadarOutput.overallRisk === "MEDIUM"
                            ? "warning"
                            : "success"
                      }
                    />
                  </div>
                  <p className="text-[#1F2440]">
                    {isFr
                      ? latestRadarOutput.summaryFr
                      : latestRadarOutput.summaryEn}
                  </p>
                  <p className="font-mono text-[11px] text-[#E85D3D]">
                    {isFr
                      ? latestRadarOutput.disclaimerFr
                      : latestRadarOutput.disclaimerEn}
                  </p>
                </div>

                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {latestRadarOutput.flags.map((flag) => {
                    const src = legalSourceMap.get(flag.legalSourceId);
                    const redlineText = isFr
                      ? flag.suggestedRedlineFr
                      : flag.suggestedRedlineEn;
                    return (
                      <div
                        key={flag.id}
                        data-testid={`radar-flag-${flag.category}`}
                        className="p-3.5 border border-[#1F2440]/20 bg-white rounded-xl space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#1F2440]">
                            {isFr ? flag.titleFr : flag.titleEn}
                          </span>
                          <StatusBadge
                            label={flag.severity}
                            tone={
                              flag.severity === "HIGH"
                                ? "danger"
                                : flag.severity === "MEDIUM"
                                  ? "warning"
                                  : "info"
                            }
                          />
                        </div>
                        <blockquote className="italic text-[#6B7290] border-l-2 border-[#E85D3D] pl-2.5 py-0.5">
                          {flag.clauseQuote}
                        </blockquote>
                        <p className="text-[#1F2440]">
                          {isFr ? flag.explanationFr : flag.explanationEn}
                        </p>
                        <div className="p-2.5 bg-emerald-950/[0.05] border border-emerald-800/20 rounded-xl flex items-start justify-between gap-2">
                          <p className="text-emerald-950 font-medium">
                            <strong>
                              {isFr ? "Redline suggéré :" : "Suggested redline:"}
                            </strong>{" "}
                            {redlineText}
                          </p>
                          <CopyButton
                            value={redlineText}
                            size="xs"
                            variant="subtle"
                            locale={locale}
                            label={isFr ? "Copier" : "Copy"}
                          />
                        </div>
                        {src && (
                          <div className="font-mono text-[11px] text-[#6B7290] flex flex-wrap items-center gap-1.5">
                            <BookOpen
                              className="w-3 h-3 text-[#E85D3D]"
                              aria-hidden="true"
                            />
                            <span>
                              {isFr ? "Source vérifiée :" : "Verified citation:"}{" "}
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noreferrer"
                                className="underline text-[#1F2440] hover:text-[#E85D3D]"
                              >
                                {src.reference}
                              </a>{" "}
                              ({src.lastReviewedDate})
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#1F2440]/10 text-xs font-mono">
                  <span className="text-[#6B7290]">
                    {isFr ? "Retour facultatif" : "Optional feedback"}{" "}
                    {latestRadar?.advisoryFeedback
                      ? `(${String(latestRadar.advisoryFeedback)})`
                      : ""}
                    :
                  </span>
                  <div className="flex gap-2">
                    {(["USEFUL", "NOT_USEFUL", "DISMISSED"] as const).map(
                      (fb) => (
                        <button
                          key={fb}
                          type="button"
                          disabled={busy}
                          data-testid={`radar-feedback-${fb.toLowerCase()}`}
                          onClick={async () => {
                            const res = await callAction(
                              {
                                action: "contract_radar_feedback",
                                aiActionId: String(latestRadar?.id),
                                feedback: fb,
                              },
                              `radar_fb_${fb}`
                            );
                            if (res) {
                              toast.info(
                                isFr
                                  ? `Retour enregistré : ${fb}`
                                  : `Feedback recorded: ${fb}`
                              );
                            }
                          }}
                          className={`tango-btn-press px-2.5 py-1 border rounded-xl ${
                            latestRadar?.advisoryFeedback === fb
                              ? "bg-[#1F2440] text-white border-[#1F2440]"
                              : "border-[#1F2440]/25 hover:bg-[#1F2440] hover:text-white"
                          }`}
                        >
                          {fb}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 3B. Deterministic Dunning / Communications Engine (Human Gate Required) */}
          <div
            data-testid="dunning-writer-panel"
            className="tango-bento-card p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="font-mono text-xs uppercase text-[#E85D3D]">
                  {isFr
                    ? "Tango Copilot · JOB-3 (Validation Humaine Requise)"
                    : "Tango Copilot · JOB-3 (Human Gate Required)"}
                </span>
                <h2 className="font-editorial text-2xl text-[#1F2440] mt-0.5">
                  {isFr
                    ? "Moteur de Relance Déterministe"
                    : "Deterministic Communications Engine"}
                </h2>
              </div>
              <StatusBadge
                label={isFr ? "Validation Humaine" : "Human Gate"}
                tone="info"
              />
            </div>

            <p className="text-xs text-[#6B7290] leading-relaxed">
              {isFr
                ? "Génère un message à partir des seuls faits déterministes du grand livre. Aucun e-mail n'est envoyé automatiquement sans votre approbation explicite."
                : "Drafts reminders strictly from deterministic ledger facts. Zero automatic sending without your explicit approval."}
            </p>

            {/* Deterministic Facts Anchor Strip */}
            <div className="p-3 bg-[#FAF6F0] border border-[#E0D7C9] rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums">
              <span className="text-[#6B7290]">
                {isFr ? "Montant déterministe :" : "Deterministic amount:"}{" "}
                <strong className="text-[#1F2440]">
                  {expectedAmountFormatted}
                </strong>
              </span>
              <span className="text-[#6B7290]">
                {isFr ? "Échéance :" : "Due:"}{" "}
                <strong className="text-[#1F2440]">
                  {targetMilestone?.dueDate ?? "—"}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                  {isFr ? "Étape de relance" : "Reminder stage"}
                </label>
                <select
                  data-testid="dunning-step-select"
                  value={dunningStep}
                  onChange={(e) =>
                    setDunningStep(
                      e.target.value as
                        | "FUNDING_NUDGE"
                        | "RELANCE_AMIABLE"
                        | "RAPPEL_FERME"
                    )
                  }
                  className="w-full px-3 py-2 border border-[#1F2440]/30 text-xs bg-white rounded-xl"
                >
                  <option value="FUNDING_NUDGE">
                    {isFr
                      ? "Appel de provisionnement"
                      : "Milestone funding nudge"}
                  </option>
                  <option value="RELANCE_AMIABLE">
                    {isFr ? "Relance amiable" : "Friendly reminder"}
                  </option>
                  <option value="RAPPEL_FERME">
                    {isFr ? "Rappel ferme d'échéance" : "Firm overdue notice"}
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                  {isFr ? "Ton du message" : "Message tone"}
                </label>
                <select
                  data-testid="dunning-tone-select"
                  value={dunningTone}
                  onChange={(e) =>
                    setDunningTone(
                      e.target.value as "WARM" | "CALM_PROFESSIONAL" | "FIRM"
                    )
                  }
                  className="w-full px-3 py-2 border border-[#1F2440]/30 text-xs bg-white rounded-xl"
                >
                  <option value="WARM">
                    {isFr ? "Chaleureux (WARM)" : "Warm (WARM)"}
                  </option>
                  <option value="CALM_PROFESSIONAL">
                    {isFr
                      ? "Calme & Professionnel (CALM)"
                      : "Calm & Professional (CALM)"}
                  </option>
                  <option value="FIRM">
                    {isFr ? "Ferme & Factuel (FIRM)" : "Firm & Factual (FIRM)"}
                  </option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="generate-dunning-btn"
                disabled={busy}
                onClick={async () => {
                  const targetMs = milestones[0]!;
                  const res = await callAction(
                    {
                      action: "generate_dunning_draft",
                      milestoneId: targetMs.id,
                      milestoneLabel: targetMs.label,
                      amountCents:
                        detail.nextFundingRequest?.amountCents ??
                        targetMs.amountCents,
                      dueDateIso: targetMs.dueDate,
                      reminderStep: dunningStep,
                      tone: dunningTone,
                      locale,
                    },
                    "generate_dunning_draft"
                  );
                  if (res && res.output) {
                    const out = res.output as DunningDraftOutput;
                    setEditedSubject(out.subject);
                    setEditedBody(out.bodyText);
                    toast.info(
                      isFr
                        ? "Brouillon de relance prêt pour revue"
                        : "Reminder draft ready for human review"
                    );
                  }
                }}
                className="tango-btn-press px-4 py-2 bg-[#1F2440] hover:bg-[#E85D3D] disabled:opacity-50 text-white text-xs font-mono uppercase rounded-xl"
              >
                {activeActionKey === "generate_dunning_draft"
                  ? isFr
                    ? "Génération..."
                    : "Generating..."
                  : isFr
                    ? "Générer le brouillon de relance →"
                    : "Generate reminder draft →"}
              </button>

              <button
                type="button"
                onClick={() => setShowStatutoryPreview((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-mono underline text-[#6B7290] hover:text-[#1F2440]"
              >
                <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isFr
                    ? " Simulateur Art. L. 441-10 (40 €)"
                    : " Art. L. 441-10 statutory preview (€40)"}
                </span>
              </button>
            </div>

            {statutoryPreview && (
              <div className="p-3.5 bg-[#FAF6F0] border border-[#1F2440]/20 rounded-xl space-y-2 text-xs font-mono">
                <div className="flex items-center justify-between">
                  <span className="uppercase text-[#E85D3D] font-bold">
                    {isFr
                      ? "Aperçu légal déterministe (Art. L. 441-10 C. com.)"
                      : "Deterministic statutory preview (Art. L. 441-10)"}
                  </span>
                  <CopyButton
                    value={statutoryPreview.bodyText}
                    size="xs"
                    variant="subtle"
                    locale={locale}
                  />
                </div>
                <div className="tabular-nums text-[11px] text-[#1F2440]">
                  Principal :{" "}
                  {statutoryPreview.deterministicFacts.principalFormatted} ·
                  Indemnité forfaitaire :{" "}
                  {formatEurCents(
                    statutoryPreview.deterministicFacts.fixedIndemnityCents,
                    locale
                  )}{" "}
                  · Intérêts BCE+10pts :{" "}
                  {formatEurCents(
                    statutoryPreview.deterministicFacts.lateInterestCents,
                    locale
                  )}
                </div>
              </div>
            )}

            {latestDunningOutput && (
              <div
                data-testid="dunning-draft-review-box"
                className="p-4 bg-[#FAF6F0] border border-[#1F2440]/20 rounded-xl space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                  <span className="text-[#E85D3D] font-bold">
                    Statut : {String(latestDunning?.status)}
                  </span>
                  {isLatestDunningDecided ? (
                    <StatusBadge
                      label={
                        isFr
                          ? `Décision enregistrée : ${String(latestDunning?.humanDecision)}`
                          : `Decision recorded: ${String(latestDunning?.humanDecision)}`
                      }
                      tone="success"
                    />
                  ) : (
                    <span
                      className={`text-[11px] ${
                        editPreservesAmount
                          ? "text-emerald-800"
                          : "text-[#9e2a10]"
                      }`}
                    >
                      {editPreservesAmount
                        ? isFr
                          ? "✓ Garde-fou d'édition : montant exact préservé"
                          : "✓ Edit-guard: exact amount preserved"
                        : isFr
                          ? "⚠ Montant exact modifié par rapport au grand livre"
                          : "⚠ Principal figure differs from ledger"}
                    </span>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                    {isFr
                      ? "Objet (modifiable avant envoi)"
                      : "Subject (editable before send)"}
                  </label>
                  <input
                    type="text"
                    disabled={isLatestDunningDecided}
                    data-testid="dunning-subject-input"
                    value={editedSubject}
                    onChange={(e) => setEditedSubject(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white disabled:bg-white/60 border border-[#1F2440]/30 text-xs font-mono rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1">
                    {isFr ? "Corps du message" : "Message body"}
                  </label>
                  <textarea
                    rows={5}
                    disabled={isLatestDunningDecided}
                    data-testid="dunning-body-input"
                    value={editedBody}
                    onChange={(e) => setEditedBody(e.target.value)}
                    className="w-full px-3 py-1.5 bg-white disabled:bg-white/60 border border-[#1F2440]/30 text-xs font-mono rounded-xl"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="dunning-approve-send-btn"
                    disabled={busy || isLatestDunningDecided}
                    onClick={async () => {
                      const res = await callAction(
                        {
                          action: "decide_dunning_draft",
                          aiActionId: String(latestDunning?.id),
                          decision: "APPROVED",
                        },
                        "dunning_approve"
                      );
                      if (res) {
                        setFeedbackBanner(
                          isFr
                            ? "Relance approuvée et envoyée au catcher d'e-mails local."
                            : "Reminder approved and sent to local email catcher."
                        );
                        toast.success(
                          isFr ? "Relance envoyée" : "Reminder sent"
                        );
                      }
                    }}
                    className="tango-btn-press px-3.5 py-2 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-50 text-white text-xs font-mono uppercase rounded-xl"
                  >
                    {isFr
                      ? "Approuver & Envoyer l'e-mail"
                      : "Approve & Send Email"}
                  </button>
                  <button
                    type="button"
                    data-testid="dunning-edit-send-btn"
                    disabled={busy || isLatestDunningDecided}
                    onClick={async () => {
                      const res = await callAction(
                        {
                          action: "decide_dunning_draft",
                          aiActionId: String(latestDunning?.id),
                          decision: "EDITED",
                          editedSubject:
                            editedSubject.trim() || latestDunningOutput.subject,
                          editedBodyText:
                            editedBody.trim() || latestDunningOutput.bodyText,
                        },
                        "dunning_edit"
                      );
                      if (res) {
                        setFeedbackBanner(
                          isFr
                            ? "Version éditée approuvée et envoyée."
                            : "Edited draft approved and sent."
                        );
                        toast.success(
                          isFr
                            ? "Version éditée envoyée"
                            : "Edited reminder sent"
                        );
                      }
                    }}
                    className="tango-btn-press px-3.5 py-2 bg-[#1F2440] hover:bg-[#E85D3D] disabled:opacity-50 text-white text-xs font-mono uppercase rounded-xl"
                  >
                    {isFr
                      ? "Enregistrer l'édition & Envoyer"
                      : "Save Edit & Send"}
                  </button>
                  <button
                    type="button"
                    data-testid="dunning-reject-btn"
                    disabled={busy || isLatestDunningDecided}
                    onClick={async () => {
                      const res = await callAction(
                        {
                          action: "decide_dunning_draft",
                          aiActionId: String(latestDunning?.id),
                          decision: "REJECTED",
                        },
                        "dunning_reject"
                      );
                      if (res) {
                        setFeedbackBanner(
                          isFr
                            ? "Brouillon de relance rejeté (aucun e-mail envoyé)."
                            : "Reminder draft rejected (no email sent)."
                        );
                        toast.info(
                          isFr ? "Brouillon rejeté" : "Draft rejected"
                        );
                      }
                    }}
                    className="tango-btn-press px-3.5 py-2 border border-[#E85D3D] text-[#E85D3D] hover:bg-[#E85D3D]/10 disabled:opacity-50 text-xs font-mono uppercase rounded-xl"
                  >
                    {isFr ? "Rejeter (Ne pas envoyer)" : "Reject (Do not send)"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* 4. Draft Invoices & Immutable Agreement Versions */}
      {showSection("VERSIONS") && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Draft Invoices */}
          <div className="tango-bento-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-mono text-xs uppercase text-[#E85D3D]">
                  {isFr
                    ? "Facturation Proforma & Suivi de Jalons"
                    : "Proforma & Milestone Invoicing"}
                </span>
                <h2 className="font-editorial text-2xl text-[#1F2440] mt-0.5">
                  {isFr
                    ? `Factures proforma PDF (${detail.draftInvoices.length})`
                    : `Proforma PDF Invoices (${detail.draftInvoices.length})`}
                </h2>
              </div>
              <button
                type="button"
                data-testid="create-draft-invoice-btn"
                disabled={busy}
                onClick={async () => {
                  const res = await callAction(
                    { action: "create_draft_invoice" },
                    "create_draft_invoice"
                  );
                  if (res) {
                    setFeedbackBanner(
                      isFr
                        ? "Facture proforma générée avec succès."
                        : "Proforma invoice generated successfully."
                    );
                    toast.success(
                      isFr
                        ? "Facture proforma créée"
                        : "Proforma invoice created"
                    );
                  }
                }}
                className="tango-btn-press inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1F2440] hover:bg-[#E85D3D] disabled:opacity-50 text-white text-xs font-mono uppercase rounded-xl"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {activeActionKey === "create_draft_invoice"
                    ? isFr
                      ? "Création..."
                      : "Creating..."
                    : isFr
                      ? "+ Générer une facture proforma"
                      : "+ Generate proforma invoice"}
                </span>
              </button>
            </div>

            <p className="text-xs font-mono text-[#6B7290]">
              {isFr
                ? "État proforma synchronisé avec vos jalons (document préparatoire hors flux certifié Plateforme Agréée)."
                : "Proforma milestone statement synchronized with your agreement (preparatory document outside certified e-invoicing)."}
            </p>

            {detail.draftInvoices.length === 0 ? (
              <p className="text-xs text-[#6B7290] bg-[#FAF6F0] p-4 rounded-xl border border-[#E0D7C9]">
                {isFr
                  ? "Aucune facture brouillon générée pour ce séquestre."
                  : "No draft invoice generated for this agreement yet."}
              </p>
            ) : (
              <div className="space-y-2">
                {detail.draftInvoices.map((inv) => (
                  <div
                    key={inv.id}
                    data-testid={`draft-invoice-row-${inv.invoiceNumber}`}
                    className="p-3.5 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums"
                  >
                    <div>
                      <strong className="text-[#1F2440]">
                        {inv.invoiceNumber}
                      </strong>{" "}
                      · {inv.issueDateIso} ·{" "}
                      <strong>{formatEurCents(inv.amountCents, locale)}</strong>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/app/invoices/${inv.id}`}
                        className="px-2.5 py-1 bg-white border border-[#1F2440]/25 hover:border-[#1F2440] rounded-xl text-[#1F2440]"
                      >
                        {isFr ? "Aperçu & Impression" : "Preview & Print"}
                      </Link>
                      <a
                        href={`/api/app/invoices/${inv.id}/pdf`}
                        data-testid={`download-invoice-pdf-${inv.invoiceNumber}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 bg-[#E85D3D] hover:bg-[#d14c2d] text-white rounded-xl"
                      >
                        PDF ↗
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Immutable Agreement Versions */}
          <div className="tango-bento-card p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <span className="font-mono text-xs uppercase text-[#E85D3D]">
                  {isFr
                    ? "Instantanés Immuables SHA-256"
                    : "Immutable SHA-256 Snapshots"}
                </span>
                <h2 className="font-editorial text-2xl text-[#1F2440] mt-0.5">
                  {isFr
                    ? `Versions de l'accord (${detail.versions.length})`
                    : `Agreement versions (${detail.versions.length})`}
                </h2>
              </div>
              <ShieldCheck
                className="w-5 h-5 text-[#1F2440]"
                aria-hidden="true"
              />
            </div>

            <div className="space-y-2.5 text-xs font-mono">
              {detail.versions.map((v) => {
                const expanded = Boolean(expandedVersionIds[v.id]);
                return (
                  <div
                    key={v.id}
                    className="p-3.5 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-xl space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <strong className="text-[#1F2440]">
                          Version v{v.versionNumber}
                        </strong>
                        <StatusBadge
                          label={
                            v.acceptedAt
                              ? isFr
                                ? `Acceptée (${v.acceptedByName})`
                                : `Accepted (${v.acceptedByName})`
                              : isFr
                                ? "Non acceptée"
                                : "Pending acceptance"
                          }
                          tone={v.acceptedAt ? "success" : "neutral"}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedVersionIds((prev) => ({
                            ...prev,
                            [v.id]: !prev[v.id],
                          }))
                        }
                        className="underline text-[#1F2440] hover:text-[#E85D3D]"
                      >
                        {expanded
                          ? isFr
                            ? "Fermer l'instantané"
                            : "Hide snapshot"
                          : isFr
                            ? "Inspecter l'instantané"
                            : "Inspect snapshot"}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 border border-[#E0D7C9] rounded-xl">
                      <span className="text-[11px] text-[#6B7290] truncate">
                        SHA-256 : {v.contentHash}
                      </span>
                      <CopyButton
                        value={v.contentHash}
                        size="xs"
                        variant="ghost"
                        locale={locale}
                        label={isFr ? "Copier hash" : "Copy hash"}
                      />
                    </div>

                    {expanded && v.snapshotJson && (
                      <div className="pt-2 border-t border-[#1F2440]/10 space-y-1.5 font-sans text-xs text-[#1F2440]">
                        <div>
                          <strong>{isFr ? "Périmètre :" : "Scope:"}</strong>{" "}
                          {v.snapshotJson.deliverableScope}
                        </div>
                        <div className="font-mono tabular-nums text-[11px] text-[#6B7290]">
                          {formatEurCents(
                            v.snapshotJson.totalAmountCents,
                            locale
                          )}{" "}
                          · {v.snapshotJson.milestones.length}{" "}
                          {isFr ? "jalon(s)" : "milestone(s)"}
                          {v.acceptedAt
                            ? ` · Signé le ${formatDateTimeLocale(v.acceptedAt, locale)}`
                            : ""}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 5. Chronological Audit Log Section */}
      {showSection("AUDIT") && (
        <section
          aria-label={isFr ? "Journal d'audit" : "Audit trail"}
          className="tango-bento-card p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-[#6B7290]">
                {isFr
                  ? "Traçabilité Chronologique Immuable"
                  : "Immutable Event Timeline"}
              </span>
              <h2 className="font-editorial text-2xl text-[#1F2440] mt-0.5">
                {isFr
                  ? `Journal d'audit du dossier (${detail.auditLogs.length})`
                  : `Agreement audit log (${detail.auditLogs.length})`}
              </h2>
            </div>
            <History className="w-5 h-5 text-[#6B7290]" aria-hidden="true" />
          </div>

          {detail.auditLogs.length === 0 ? (
            <p className="text-xs font-mono text-[#6B7290]">
              {isFr ? "Aucun événement enregistré." : "No audit events yet."}
            </p>
          ) : (
            <div className="divide-y divide-[#1F2440]/10 text-xs max-h-80 overflow-y-auto pr-1">
              {detail.auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[11px] uppercase px-2 py-0.5 bg-[#FAF6F0] border border-[#E0D7C9] text-[#1F2440] rounded-xl shrink-0">
                      {log.actorRole}
                    </span>
                    <span className="text-[#1F2440]">
                      {isFr ? log.summaryFr : log.summaryEn}
                    </span>
                  </div>
                  <span className="font-mono tabular-nums text-[#6B7290] shrink-0">
                    {formatDateTimeLocale(log.createdAt, locale)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Accessible Confirmation Modal for Freelancer Dispute Escalation */}
      <ConfirmDialog
        open={Boolean(disputeTargetMsId)}
        tone="danger"
        busy={busy}
        locale={locale}
        title={
          isFr
            ? "Ouvrir un litige et geler ce jalon ?"
            : "Open a dispute and freeze this milestone?"
        }
        description={
          <div className="space-y-3">
            <p>
              {isFr
                ? "L'ouverture d'un litige suspend immédiatement les actions automatiques sur ce jalon et transmet le dossier à la médiation humaine de l'équipe Opérations (/ops)."
                : "Opening a dispute immediately freezes this milestone and routes the agreement to human Operations (/ops) mediation."}
            </p>
            <div>
              <label className="block text-xs font-mono uppercase text-[#6B7290] mb-1">
                {isFr ? "Motif factuel du litige *" : "Factual dispute reason *"}
              </label>
              <textarea
                rows={3}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-[#1F2440]/30 text-xs rounded-xl"
              />
            </div>
          </div>
        }
        consequences={
          isFr
            ? [
                "Les fonds cantonnés sur ce jalon demeurent intégralement protégés.",
                "Aucune décision de remboursement ou déblocage n'est prise par IA.",
              ]
            : [
                "Secured funds on this milestone remain 100% ring-fenced.",
                "All dispute outcomes are decided by human staff in /ops.",
              ]
        }
        confirmLabel={
          isFr ? "Confirmer l'ouverture du litige" : "Confirm dispute"
        }
        onCancel={() => setDisputeTargetMsId(null)}
        onConfirm={handleConfirmOpenDispute}
      />
    </div>
  );
}
