"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Download,
  ExternalLink,
  FileCheck2,
  Globe,
  History,
  Landmark,
  Loader2,
  Lock,
  RefreshCw,
  Scale,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { TangoApplicationService } from "@tango/db";
import {
  TestModeWorkspaceBar,
  formatDateTimeLocale,
  formatEurCents,
  StatusBadge,
  TangoLoopMark,
} from "@tango/ui";
import {
  CopyButton,
  InlineToastBanner,
  MilestoneStepper,
  useToast,
  type MilestoneStepItem,
  type StepStatus,
} from "@/components/ui";

export type ClientGuestBundle = Awaited<
  ReturnType<TangoApplicationService["getSequestreDetailForClientToken"]>
>;

type FundingScenario =
  | "CARD_SUCCESS"
  | "CARD_FAILURE"
  | "SEPA_PENDING"
  | "SEPA_PENDING_THEN_SUCCESS"
  | "SEPA_FAILURE"
  | "EXPIRED_SESSION";

function encodeUtf8Base64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function formatMilestoneHumanStatus(status: string, isEn: boolean): string {
  const mapFr: Record<string, string> = {
    PENDING_FUNDING: "En attente de financement",
    PARTIALLY_FUNDED: "Partiellement financé",
    FUNDED: "Financé · En cours",
    SUBMITTED: "Livrable soumis · À valider",
    CHANGES_REQUESTED: "Révisions demandées",
    APPROVED: "Approuvé · Libération en cours",
    RELEASED: "Fonds libérés",
    REFUNDED: "Fonds remboursés",
    CANCELLED: "Annulé",
  };
  const mapEn: Record<string, string> = {
    PENDING_FUNDING: "Awaiting funding",
    PARTIALLY_FUNDED: "Partially funded",
    FUNDED: "Funded · In progress",
    SUBMITTED: "Deliverable submitted · Needs review",
    CHANGES_REQUESTED: "Revision requested",
    APPROVED: "Approved · Releasing",
    RELEASED: "Funds released",
    REFUNDED: "Funds refunded",
    CANCELLED: "Cancelled",
  };
  return (isEn ? mapEn[status] : mapFr[status]) ?? status;
}

export function ClientGuestWorkspace({
  token,
  bundle,
  initialLocale = "fr",
}: {
  token: string;
  bundle: ClientGuestBundle;
  initialLocale?: "fr" | "en";
}) {
  const router = useRouter();
  const toast = useToast();
  const [locale, setLocale] = useState<"fr" | "en">(initialLocale);
  const isEn = locale === "en";

  const seq = bundle.sequestre;
  const freelancer = bundle.freelancer;
  const client = bundle.client;
  const currentVersion = bundle.versions.find(
    (v) => v.versionNumber === seq.currentVersion
  );
  const studioName =
    freelancer?.businessName || freelancer?.displayName || "Studio Freelance";
  const clientOrgName =
    client?.companyName || client?.name || (isEn ? "Client Guest" : "Client Invité");

  // Protection card collapsible state (open by default prior to acceptance)
  const [protectionOpen, setProtectionOpen] = useState<boolean>(
    !currentVersion?.acceptedAt
  );
  const [showVersionHistory, setShowVersionHistory] = useState<boolean>(false);

  // Acceptance form state
  const [acceptedByName, setAcceptedByName] = useState(
    client?.name ?? "Marc Lefèvre"
  );
  const [acceptedByEmail, setAcceptedByEmail] = useState(
    client?.email ?? "marc.lefevre@lumiere-retail.fr"
  );
  const [explicitCheckbox, setExplicitCheckbox] = useState(false);

  // Change request & dispute states
  const [changeReasonByMs, setChangeReasonByMs] = useState<
    Record<string, string>
  >({});
  const [disputeReason, setDisputeReason] = useState("");
  const defaultDisputeMsId =
    bundle.milestones.find(
      (m) =>
        ["SUBMITTED", "FUNDED", "CHANGES_REQUESTED", "PARTIALLY_FUNDED"].includes(
          m.status
        ) && !m.isDisputed
    )?.id ??
    bundle.milestones[0]?.id ??
    "";
  const [disputeMilestoneId, setDisputeMilestoneId] =
    useState<string>(defaultDisputeMsId);
  const [disputeEvidenceNote, setDisputeEvidenceNote] = useState(
    "Capture comparative par rapport aux critères d'acceptation signés."
  );

  const [busy, setBusy] = useState(false);
  const [pendingActionKey, setPendingActionKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const callClientApi = async (
    payload: Record<string, unknown>,
    actionKey: string
  ) => {
    setBusy(true);
    setPendingActionKey(actionKey);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(`/api/client/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as Record<string, unknown>;
      if (!res.ok || !data.ok) {
        const msg = String(
          data.error ??
            (isEn ? "Unable to complete action." : "Erreur lors de l'action.")
        );
        setError(msg);
        toast.error(isEn ? "Action declined" : "Action refusée", msg);
        return null;
      }
      router.refresh();
      return data;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : isEn
            ? "Network error"
            : "Erreur réseau";
      setError(msg);
      toast.error(isEn ? "Network error" : "Erreur réseau", msg);
      return null;
    } finally {
      setBusy(false);
      setPendingActionKey(null);
    }
  };

  const handleAcceptAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await callClientApi(
      {
        action: "accept_agreement",
        versionNumber: seq.currentVersion,
        acceptedByName,
        acceptedByEmail,
        explicitConsentChecked: explicitCheckbox,
        locale,
      },
      "accept_agreement"
    );
    if (res) {
      const msg = isEn
        ? `Agreement version v${seq.currentVersion} accepted.`
        : `Accord version v${seq.currentVersion} accepté avec succès.`;
      setFeedback(msg);
      toast.success(
        isEn ? `Agreement v${seq.currentVersion} signed` : `Accord v${seq.currentVersion} accepté`,
        isEn
          ? "You can now proceed to simulated milestone funding."
          : "Vous pouvez maintenant procéder au provisionnement sécurisé."
      );
    }
  };

  const handleSimulateFunding = async (scenario: FundingScenario) => {
    const res = await callClientApi(
      {
        action: "simulate_funding",
        scenario,
      },
      `funding:${scenario}`
    );
    if (res) {
      const isFailureLike =
        scenario === "CARD_FAILURE" ||
        scenario === "SEPA_FAILURE" ||
        scenario === "EXPIRED_SESSION";
      const msg = isEn
        ? `Test payment (${scenario}) processed.`
        : `Paiement de test (${scenario}) traité.`;
      setFeedback(msg);
      if (isFailureLike) {
        toast.warning(
          isEn ? `Scenario ${scenario} recorded` : `Scénario ${scenario} enregistré`,
          isEn
            ? "No ledger entry posted — you can retry with a succeeding rail anytime."
            : "Aucune écriture comptable générée — vous pouvez relancer un règlement valide."
        );
      } else {
        toast.success(
          isEn ? "Test payment processed" : "Paiement de test traité",
          msg
        );
      }
    }
  };

  const handleReplayWebhook = async () => {
    const res = await callClientApi(
      { action: "replay_last_webhook" },
      "replay_webhook"
    );
    if (res) {
      const msg = isEn
        ? `Webhook replay tested: duplicateIgnored=${String(res.duplicateIgnored)}`
        : `Rejeu de webhook testé : duplicateIgnored=${String(res.duplicateIgnored)} (aucune double écriture comptable).`;
      setFeedback(msg);
      toast.info(
        isEn ? "Webhook idempotency verified" : "Idempotence webhook vérifiée",
        `duplicateIgnored=${String(res.duplicateIgnored)}`
      );
    }
  };

  const handleApproveMilestone = async (
    milestoneId: string,
    orderIndex: number
  ) => {
    const res = await callClientApi(
      {
        action: "approve_milestone",
        milestoneId,
      },
      `approve:${milestoneId}`
    );
    if (res) {
      const msg = isEn
        ? `Milestone ${orderIndex} approved and simulated release confirmed.`
        : `Jalon ${orderIndex} approuvé et instruction de libération simulée confirmée.`;
      setFeedback(msg);
      toast.success(
        isEn
          ? `Milestone ${orderIndex} released`
          : `Jalon ${orderIndex} approuvé & libéré`,
        msg
      );
    }
  };

  const handleRequestChanges = async (
    milestoneId: string,
    orderIndex: number
  ) => {
    const reason = (changeReasonByMs[milestoneId] ?? "").trim();
    const res = await callClientApi(
      {
        action: "request_changes",
        milestoneId,
        reason,
      },
      `changes:${milestoneId}`
    );
    if (res) {
      setChangeReasonByMs((prev) => ({ ...prev, [milestoneId]: "" }));
      const msg = isEn
        ? `Change request recorded for Milestone ${orderIndex}. Milestone returned to revision.`
        : `Demande de modification enregistrée sur le Jalon ${orderIndex}. Le jalon est repassé en révision.`;
      setFeedback(msg);
      toast.info(
        isEn ? "Revision requested" : "Modifications demandées",
        msg
      );
    }
  };

  const handleOpenDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await callClientApi(
      {
        action: "open_dispute",
        milestoneId: disputeMilestoneId || bundle.milestones[0]?.id || "",
        openedByName: acceptedByName || client?.name || "Client",
        reason: `${disputeReason} (${disputeEvidenceNote})`,
        uploadedFiles: [
          {
            filename: "preuve-litige-client.txt",
            mimeType: "text/plain",
            contentBase64: encodeUtf8Base64(
              `Evidence: ${disputeEvidenceNote} | Reason: ${disputeReason}`
            ),
          },
        ],
      },
      "open_dispute"
    );
    if (res) {
      setDisputeReason("");
      const msg = isEn
        ? "Dispute opened. Funds on disputed milestone are frozen pending human operations review."
        : "Litige ouvert. Les fonds du jalon contesté sont gelés en attente de revue humaine par l'équipe Opérations.";
      setFeedback(msg);
      toast.warning(
        isEn ? "Dispute opened · Milestone frozen" : "Litige ouvert · Fonds gelés",
        msg
      );
    }
  };

  // Financial & Journey derived metrics
  const totalContractCents = seq.totalAmountCents;
  const fundedCents = bundle.balances.cumulativeFundedCents;
  const releasedCents = bundle.balances.releasedPrincipalCents;
  const refundedCents = bundle.balances.refundedPrincipalCents;
  const remainingProtectedCents = bundle.balances.securedPrincipalCents;

  const releasedPct =
    totalContractCents > 0
      ? Math.min(100, (releasedCents / totalContractCents) * 100)
      : 0;
  const protectedPct =
    totalContractCents > 0
      ? Math.min(
          100 - releasedPct,
          (remainingProtectedCents / totalContractCents) * 100
        )
      : 0;
  const refundedPct =
    totalContractCents > 0
      ? Math.min(
          100 - releasedPct - protectedPct,
          (refundedCents / totalContractCents) * 100
        )
      : 0;

  const submittedMilestones = bundle.milestones.filter(
    (m) => m.status === "SUBMITTED" && !m.isDisputed
  );
  const releasedMilestonesCount = bundle.milestones.filter(
    (m) => m.status === "RELEASED"
  ).length;
  const reviewedOrReleasedCount = bundle.milestones.filter((m) =>
    ["APPROVED", "RELEASED"].includes(m.status)
  ).length;

  const isAccepted = Boolean(currentVersion?.acceptedAt);
  const hasPendingFunding = isAccepted && Boolean(bundle.nextFundingRequest);
  const isCompleted =
    seq.status === "COMPLETED" ||
    (bundle.milestones.length > 0 &&
      releasedMilestonesCount === bundle.milestones.length);

  const journeySteps = useMemo<MilestoneStepItem[]>(() => {
    const step1Status: StepStatus = isAccepted ? "completed" : "current";
    const step2Status: StepStatus = !isAccepted
      ? "upcoming"
      : hasPendingFunding && fundedCents === 0
        ? "current"
        : hasPendingFunding
          ? "current"
          : "completed";
    const step3Status: StepStatus = bundle.isDisputed
      ? "danger"
      : isCompleted
        ? "completed"
        : submittedMilestones.length > 0
          ? "current"
          : isAccepted && !hasPendingFunding
            ? "current"
            : "upcoming";
    const step4Status: StepStatus = isCompleted
      ? "completed"
      : releasedMilestonesCount > 0 && submittedMilestones.length === 0 && !hasPendingFunding
        ? "current"
        : "upcoming";

    return [
      {
        id: "review-agreement",
        label: isEn ? "1. Review & Agreement" : "1. Revue & Accord",
        sublabel: isAccepted
          ? isEn
            ? `Signed v${seq.currentVersion} (${currentVersion?.acceptedByName ?? "Client"})`
            : `Signé v${seq.currentVersion} (${currentVersion?.acceptedByName ?? "Client"})`
          : isEn
            ? `Explicit consent on v${seq.currentVersion} scope`
            : `Validation explicite de la v${seq.currentVersion}`,
        meta: `v${seq.currentVersion}`,
        status: step1Status,
      },
      {
        id: "secure-funding",
        label: isEn ? "2. Secured Funding" : "2. Financement sécurisé",
        sublabel: hasPendingFunding
          ? isEn
            ? `Next tranche: ${formatEurCents(bundle.nextFundingRequest!.amountCents, locale)}`
            : `Tranche attendue : ${formatEurCents(bundle.nextFundingRequest!.amountCents, locale)}`
          : fundedCents > 0
            ? isEn
              ? "Milestones ring-fenced in ledger"
              : "Fonds alloués aux jalons"
            : isEn
              ? "Awaiting agreement signature"
              : "Après signature de l'accord",
        meta: formatEurCents(fundedCents, locale),
        status: step2Status,
      },
      {
        id: "deliverable-review",
        label: isEn ? "3. Deliverable Review" : "3. Revue des livrables",
        sublabel: bundle.isDisputed
          ? isEn
            ? "Frozen pending human mediation"
            : "Gel conservatoire · Médiation humaine"
          : submittedMilestones.length > 0
            ? isEn
              ? `${submittedMilestones.length} deliverable(s) awaiting your sign-off`
              : `${submittedMilestones.length} livrable(s) en attente de votre validation`
            : isCompleted
              ? isEn
                ? "All acceptance criteria verified"
                : "Tous les critères ont été validés"
              : isEn
                ? `Submitted by ${studioName}`
                : `Dépôt des preuves par ${studioName}`,
        meta: `${reviewedOrReleasedCount}/${bundle.milestones.length}`,
        status: step3Status,
      },
      {
        id: "milestone-release",
        label: isEn ? "4. Milestone Release" : "4. Déblocage des jalons",
        sublabel: isCompleted
          ? isEn
            ? "100% settled with balanced ledger"
            : "Mission clôturée · Écritures équilibrées"
          : isEn
            ? "Released strictly upon your approval"
            : "Déblocage uniquement sur votre accord",
        meta: `${releasedMilestonesCount}/${bundle.milestones.length}`,
        status: step4Status,
      },
    ];
  }, [
    isAccepted,
    hasPendingFunding,
    fundedCents,
    bundle.isDisputed,
    bundle.nextFundingRequest,
    bundle.milestones.length,
    isCompleted,
    submittedMilestones.length,
    seq.currentVersion,
    currentVersion?.acceptedByName,
    isEn,
    locale,
    studioName,
    reviewedOrReleasedCount,
    releasedMilestonesCount,
  ]);

  const nextActionGuidance = useMemo(() => {
    if (bundle.isDisputed) {
      return {
        badge: isEn ? "Dispute Freeze Active" : "Gel Conservatoire Actif",
        tone: "danger" as const,
        text: isEn
          ? "A milestone dispute is open. Disputed funds remain frozen until a human Tango Operations analyst issues a documented decision."
          : "Un litige est ouvert sur cette mission. Les fonds du jalon concerné restent gelés jusqu'à la décision motivée d'un analyste humain Tango Opérations.",
        targetId: "section-dispute",
      };
    }
    if (!isAccepted) {
      return {
        badge: isEn ? "Action Needed · Step 1" : "Action attendue · Étape 1",
        tone: "coral" as const,
        text:
          seq.currentVersion > 1
            ? isEn
              ? `${studioName} published updated Agreement Version v${seq.currentVersion}. Review the revised scope below and confirm your explicit acceptance.`
              : `${studioName} a publié une mise à jour contractuelle (Version v${seq.currentVersion}). Vérifiez le périmètre révisé ci-dessous et confirmez votre acceptation.`
            : isEn
              ? `Review the scope, milestones, and acceptance criteria proposed by ${studioName}, then sign Agreement v${seq.currentVersion} below.`
              : `Vérifiez le périmètre, l'échéancier et les critères binaires proposés par ${studioName}, puis validez l'accord v${seq.currentVersion} ci-dessous.`,
        targetId: "section-acceptance",
      };
    }
    if (submittedMilestones.length > 0) {
      const firstSub = submittedMilestones[0]!;
      return {
        badge: isEn ? "Action Needed · Step 3" : "Action attendue · Étape 3",
        tone: "coral" as const,
        text: isEn
          ? `Milestone ${firstSub.orderIndex} ("${firstSub.label}") has been submitted with evidence. Review the checklist below to approve release or request revisions.`
          : `Le Jalon ${firstSub.orderIndex} (« ${firstSub.label} ») a été soumis avec ses preuves. Vérifiez les critères ci-dessous pour approuver la libération ou demander des ajustements.`,
        targetId: "section-milestones",
      };
    }
    if (hasPendingFunding && bundle.nextFundingRequest) {
      return {
        badge: isEn ? "Action Needed · Step 2" : "Action attendue · Étape 2",
        tone: "navy" as const,
        text: isEn
          ? `Fund the scheduled tranche of ${formatEurCents(bundle.nextFundingRequest.amountCents, locale)} using the deterministic Card/SEPA simulator below.`
          : `Provisionnez la tranche prévue de ${formatEurCents(bundle.nextFundingRequest.amountCents, locale)} via le simulateur déterministe Carte / SEPA ci-dessous.`,
        targetId: "section-funding",
      };
    }
    if (isCompleted) {
      return {
        badge: isEn ? "Agreement Completed" : "Mission Clôturée",
        tone: "emerald" as const,
        text: isEn
          ? "All milestones have been reviewed, approved, and settled. You can download the immutable JSON audit snapshot anytime."
          : "Tous les jalons ont été validés et libérés en partie double. Vous pouvez télécharger l'instantané JSON certifié à tout moment.",
        targetId: "section-audit",
      };
    }
    return {
      badge: isEn ? "Funds Protected · In Progress" : "Fonds Protégés · En cours",
      tone: "navy" as const,
      text: isEn
        ? `No action required right now. ${studioName} is preparing the next deliverable; you will review evidence here before any release.`
        : `Aucune action requise de votre part pour l'instant. ${studioName} prépare le prochain livrable ; vous vérifierez les preuves ici avant tout déblocage.`,
      targetId: "section-milestones",
    };
  }, [
    bundle.isDisputed,
    bundle.nextFundingRequest,
    hasPendingFunding,
    isAccepted,
    isCompleted,
    isEn,
    locale,
    seq.currentVersion,
    studioName,
    submittedMilestones,
  ]);

  const scrollToSection = (elementId: string) => {
    if (typeof document === "undefined") return;
    const el = document.getElementById(elementId);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const truncatedHash = currentVersion?.contentHash
    ? `${currentVersion.contentHash.slice(0, 14)}…${currentVersion.contentHash.slice(-10)}`
    : "—";

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF6F0] text-[#1F2440]">
      <TestModeWorkspaceBar locale={locale} />

      {/* Calm, High-Trust Bilateral Header */}
      <header className="bg-white/95 backdrop-blur-sm border-b border-[#1F2440]/15 sticky top-0 z-30 shadow-[0_1px_2px_rgba(31,36,64,0.04)]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <TangoLoopMark variant="light" className="w-8 h-6 shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-editorial text-xl font-semibold tracking-tight text-[#1F2440]">
                  Tango Séquestre
                </span>
                <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[11px] uppercase px-2 py-0.5 bg-[#FAF6F0] border border-[#1F2440]/20 text-[#1F2440] rounded-sm truncate max-w-[220px]">
                  <Building2 className="w-3 h-3 text-[#E85D3D] shrink-0" aria-hidden="true" />
                  <span className="truncate">{studioName}</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] uppercase px-2 py-0.5 bg-[#1F2440] text-[#FAF6F0] rounded-sm">
                  v{seq.currentVersion}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] font-mono text-[#6B7290]">
                <span className="inline-flex items-center gap-1 text-emerald-900">
                  <Lock className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                  {isEn
                    ? "Guest Client Workspace · No account required"
                    : "Espace Client Sécurisé · Sans création de compte"}
                </span>
                <span className="hidden md:inline text-[#E0D7C9]">·</span>
                <span className="hidden md:inline text-[#6B7290]">
                  {isEn
                    ? "Test Mode · Sample Payment Methods"
                    : "Mode Test · Moyens de paiement de test"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="client-locale-switch-btn"
              onClick={() => setLocale(isEn ? "fr" : "en")}
              title={
                isEn
                  ? "Basculer l'interface en français"
                  : "Switch workspace interface to English"
              }
              className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF6F0] border border-[#1F2440]/25 hover:border-[#1F2440] text-xs font-mono uppercase rounded-sm transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-[#E85D3D]" aria-hidden="true" />
              <span>{isEn ? "FR · Français" : "EN · English"}</span>
            </button>

            <CopyButton
              value={`/s/${token}`}
              resolveOrigin
              locale={locale}
              variant="subtle"
              size="sm"
              label={isEn ? "Copy Link" : "Copier lien"}
              copiedLabel={isEn ? "Link copied!" : "Lien copié !"}
            />

            <a
              href={`/api/client/${token}`}
              data-testid="download-agreement-snapshot-btn"
              target="_blank"
              rel="noreferrer"
              className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1F2440] hover:bg-[#E85D3D] text-white text-xs font-mono uppercase rounded-sm transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isEn ? "JSON Snapshot ↗" : "Instantané JSON ↗"}
              </span>
            </a>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-7 space-y-7"
      >
        {/* Inline Action Feedback & Errors */}
        {feedback && (
          <InlineToastBanner
            data-testid="client-feedback-banner"
            tone="success"
            title={isEn ? "Workspace Updated" : "Confirmation enregistrée"}
            message={feedback}
            onDismiss={() => setFeedback(null)}
          />
        )}
        {error && (
          <InlineToastBanner
            data-testid="client-error-banner"
            tone="error"
            title={isEn ? "Action could not be completed" : "Action interrompue"}
            message={error}
            onDismiss={() => setError(null)}
          />
        )}

        {/* 4-Step Bilateral Journey Progress Bar + Live Next-Action Guidance */}
        <section
          aria-label={
            isEn ? "Bilateral Séquestre Journey" : "Parcours bilatéral du séquestre"
          }
          className="bg-white border border-[#1F2440]/15 rounded-sm p-4 sm:p-5 shadow-[0_1px_2px_rgba(31,36,64,0.04)] space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#6B7290]">
              {isEn
                ? "Your 4-Step Bilateral Journey"
                : "Votre parcours bilatéral en 4 étapes"}
            </span>
            {isEn && (
              <span className="text-[11px] font-mono text-[#6B7290] bg-[#FAF6F0] px-2 py-0.5 border border-[#E0D7C9] rounded-sm">
                UI translated for international review · Signed contract snapshot governs legal terms
              </span>
            )}
          </div>

          <MilestoneStepper
            data-testid="client-journey-stepper"
            steps={journeySteps}
            size="sm"
            ariaLabel={
              isEn ? "Client Séquestre Progress" : "Progression du séquestre client"
            }
            onStepClick={(idx) => {
              const targets = [
                isAccepted ? "section-agreement" : "section-acceptance",
                hasPendingFunding ? "section-funding" : "section-agreement",
                "section-milestones",
                isCompleted ? "section-audit" : "section-milestones",
              ];
              scrollToSection(targets[idx] ?? "section-agreement");
            }}
          />

          <div
            className={`rounded-sm px-4 py-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
              nextActionGuidance.tone === "danger"
                ? "bg-[#E85D3D]/10 border-[#E85D3D]/50 text-[#1F2440]"
                : nextActionGuidance.tone === "coral"
                  ? "bg-[#FAF6F0] border-[#E85D3D]/45 text-[#1F2440]"
                  : nextActionGuidance.tone === "emerald"
                    ? "bg-emerald-950/5 border-emerald-700/30 text-emerald-950"
                    : "bg-[#FAF6F0] border-[#1F2440]/15 text-[#1F2440]"
            }`}
          >
            <div className="space-y-0.5">
              <span className="inline-block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#E85D3D]">
                {nextActionGuidance.badge}
              </span>
              <p className="text-xs sm:text-sm leading-relaxed">
                {nextActionGuidance.text}
              </p>
            </div>
            <button
              type="button"
              onClick={() => scrollToSection(nextActionGuidance.targetId)}
              className="tango-btn-press shrink-0 self-start sm:self-center px-3 py-1.5 bg-[#1F2440] hover:bg-[#E85D3D] text-[#FAF6F0] font-mono text-[11px] uppercase tracking-wider rounded-sm transition-colors"
            >
              {isEn ? "Go to step ↓" : "Voir l'étape ↓"}
            </button>
          </div>
        </section>

        {/* Agreement Overview, Co-Branded Bilateral Identity & Financial Summary Vault */}
        <section
          id="section-agreement"
          className="bg-white border border-[#1F2440]/20 p-6 md:p-8 rounded-sm shadow-[0_1px_2px_rgba(31,36,64,0.04)] space-y-6"
        >
          {/* Status & Bilateral Parties */}
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-[#1F2440]/15 pb-6">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="client-sequestre-status"
                  className="font-mono text-xs uppercase px-2.5 py-0.5 bg-[#1F2440] text-white rounded-sm"
                >
                  {seq.status}
                </span>
                <span
                  data-testid="client-version-badge"
                  className="font-mono tabular-nums text-xs uppercase px-2.5 py-0.5 border border-[#1F2440]/30 bg-[#FAF6F0] rounded-sm font-semibold"
                >
                  Version v{seq.currentVersion}
                </span>
                {currentVersion?.acceptedAt ? (
                  <StatusBadge
                    label={
                      isEn
                        ? `Accepted by ${currentVersion.acceptedByName}`
                        : `Version v${seq.currentVersion} acceptée par ${currentVersion.acceptedByName}`
                    }
                    tone="success"
                  />
                ) : (
                  <StatusBadge
                    label={
                      isEn
                        ? `Awaiting Client Acceptance (v${seq.currentVersion})`
                        : `En attente de votre acceptation (v${seq.currentVersion})`
                    }
                    tone="warning"
                  />
                )}
                {bundle.isDisputed && (
                  <StatusBadge
                    label={isEn ? "DISPUTE FREEZE" : "LITIGE · GEL ACTIF"}
                    tone="danger"
                  />
                )}
              </div>

              <h1 className="font-editorial text-3xl md:text-4xl leading-[1.1] tracking-tight text-[#1F2440]">
                {seq.title}
              </h1>
              <p className="text-sm text-[#6B7290] leading-relaxed max-w-2xl">
                {seq.description}
              </p>

              {/* Co-Branded Bilateral Counterparty Pill Bar */}
              <div className="pt-1 flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm text-[#1F2440]">
                  <span className="text-[10px] uppercase text-[#E85D3D] font-bold">
                    {isEn ? "Provider" : "Prestataire"}
                  </span>
                  <strong>{studioName}</strong>
                  {freelancer?.siret && (
                    <span className="text-[#6B7290] tabular-nums">
                      · SIRET {freelancer.siret}
                    </span>
                  )}
                </span>
                <span className="text-[#6B7290]" aria-hidden="true">
                  ↔
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm text-[#1F2440]">
                  <span className="text-[10px] uppercase text-[#1F2440]/70 font-bold">
                    {isEn ? "Client" : "Client"}
                  </span>
                  <strong>{clientOrgName}</strong>
                  {client?.email && (
                    <span className="text-[#6B7290]">· {client.email}</span>
                  )}
                </span>
              </div>
            </div>

            <div className="text-left md:text-right font-mono tabular-nums space-y-1 shrink-0 bg-[#FAF6F0] border border-[#E0D7C9] p-4 rounded-sm">
              <div className="text-[11px] uppercase tracking-wider text-[#6B7290]">
                {isEn ? "Total Agreement (Excl. Tax)" : "Montant Total de l'Accord HT"}
              </div>
              <div className="text-3xl font-bold text-[#1F2440]">
                {formatEurCents(seq.totalAmountCents, locale)}
              </div>
              <div className="text-xs text-[#E85D3D] font-medium">
                {seq.depositBps < 10000
                  ? isEn
                    ? `${(seq.depositBps / 100).toFixed(0)}% Initial Acompte + Milestone Top-ups`
                    : `Acompte initial ${(seq.depositBps / 100).toFixed(0)} % + Compléments par jalon`
                  : isEn
                    ? "100% Upfront Milestone Funding"
                    : "Provisionnement intégral (100 %)"}
              </div>
            </div>
          </div>

          {/* Balanced Financial Summary Bar (Vault Anchor Card) */}
          <div
            data-testid="client-financial-summary-bar"
            className="bg-[#1F2440] text-[#FAF6F0] rounded-sm p-5 space-y-4 border border-[#1F2440]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <span className="uppercase tracking-wider text-[#F2B880] font-semibold">
                {isEn
                  ? "Balanced Séquestre Position · Double-Entry Ledger"
                  : "Synthèse Financière du Séquestre · Partie Double"}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                {bundle.balances.isBalanced
                  ? isEn
                    ? "Ledger Balanced (Debits = Credits)"
                    : "Grand Livre Équilibré (Débits = Crédits)"
                  : isEn
                    ? "Reconciling"
                    : "En rapprochement"}
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
              <div className="space-y-1 border-l-2 border-[#A8ADC4]/40 pl-3">
                <div className="text-[11px] font-mono uppercase text-[#A8ADC4]">
                  {isEn ? "Total Contract" : "Total Contrat"}
                </div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#FAF6F0]">
                  {formatEurCents(totalContractCents, locale)}
                </div>
                <div className="text-[11px] font-mono text-[#A8ADC4]">
                  {bundle.milestones.length}{" "}
                  {isEn ? "milestone(s)" : "jalon(s) contractuel(s)"}
                </div>
              </div>

              <div className="space-y-1 border-l-2 border-[#F2B880] pl-3">
                <div className="text-[11px] font-mono uppercase text-[#F2B880]">
                  {isEn ? "Funded" : "Provisionné"}
                </div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#FAF6F0]">
                  {formatEurCents(fundedCents, locale)}
                </div>
                <div className="text-[11px] font-mono text-[#A8ADC4]">
                  {bundle.fundingProjection}
                </div>
              </div>

              <div className="space-y-1 border-l-2 border-emerald-400 pl-3">
                <div className="text-[11px] font-mono uppercase text-emerald-300">
                  {isEn ? "Released" : "Libéré"}
                </div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#FAF6F0]">
                  {formatEurCents(releasedCents, locale)}
                </div>
                <div className="text-[11px] font-mono text-[#A8ADC4]">
                  {refundedCents > 0
                    ? isEn
                      ? `+ ${formatEurCents(refundedCents, locale)} refunded`
                      : `+ ${formatEurCents(refundedCents, locale)} remboursé`
                    : isEn
                      ? `${releasedMilestonesCount}/${bundle.milestones.length} released`
                      : `${releasedMilestonesCount}/${bundle.milestones.length} jalon(s) débloqué(s)`}
                </div>
              </div>

              <div className="space-y-1 border-l-2 border-[#E85D3D] pl-3">
                <div className="text-[11px] font-mono uppercase text-[#F2B880]">
                  {isEn ? "Remaining Protected" : "Restant protégé"}
                </div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#F2B880]">
                  {formatEurCents(remainingProtectedCents, locale)}
                </div>
                <div className="text-[11px] font-mono text-[#A8ADC4]">
                  {isEn ? "Ring-fenced right now" : "Cantonné actuellement"}
                </div>
              </div>
            </div>

            {/* Proportional Visual Allocation Bar */}
            <div className="space-y-1.5 pt-1">
              <div
                className="h-2 w-full bg-white/10 rounded-full overflow-hidden flex"
                role="img"
                aria-label={
                  isEn
                    ? `Released ${releasedPct.toFixed(0)}%, Protected ${protectedPct.toFixed(0)}%`
                    : `Libéré ${releasedPct.toFixed(0)} %, Protégé ${protectedPct.toFixed(0)} %`
                }
              >
                {releasedPct > 0 && (
                  <div
                    style={{ width: `${releasedPct}%` }}
                    className="bg-emerald-400 transition-all duration-300"
                  />
                )}
                {protectedPct > 0 && (
                  <div
                    style={{ width: `${protectedPct}%` }}
                    className="bg-[#F2B880] transition-all duration-300"
                  />
                )}
                {refundedPct > 0 && (
                  <div
                    style={{ width: `${refundedPct}%` }}
                    className="bg-[#E85D3D] transition-all duration-300"
                  />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-[#A8ADC4]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  {isEn ? "Released to Freelancer" : "Libéré au freelance"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#F2B880]" />
                  {isEn ? "Protected in Séquestre" : "Protégé en séquestre"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-white/25" />
                  {isEn ? "Remaining Unfunded" : "Reste à provisionner"}
                </span>
              </div>
            </div>
          </div>

          {/* Three Scannable Counterparty / Fee / Integrity Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-sm space-y-1.5">
              <div className="font-mono uppercase text-[#E85D3D] font-semibold">
                {isEn ? "Freelancer Studio" : "Identité du Freelance"}
              </div>
              <div className="font-bold text-sm text-[#1F2440]">
                {studioName}
              </div>
              <div className="font-mono tabular-nums text-[#6B7290]">
                SIRET : {freelancer?.siret || "—"} · KYC Simulé :{" "}
                <strong className="text-[#1F2440]">
                  {freelancer?.kycStatus}
                </strong>
              </div>
              <div className="text-[#6B7290] leading-snug">
                {freelancer?.address}
              </div>
            </div>

            <div className="p-4 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-sm space-y-1.5">
              <div className="font-mono uppercase text-[#E85D3D] font-semibold">
                {isEn
                  ? "Provisional Fee Breakdown"
                  : "Frais Séquestre & Répartition"}
              </div>
              <div className="font-mono tabular-nums font-bold text-sm text-[#1F2440]">
                {isEn ? "Estimated Fee: " : "Barème estimé : "}
                {formatEurCents(bundle.pricing.estimatedFeeCents, locale)}
              </div>
              <div className="font-mono tabular-nums text-[#6B7290]">
                {isEn ? "Client: " : "Part client : "}
                {formatEurCents(bundle.pricing.clientFeeShareCents, locale)} ·{" "}
                {isEn ? "Freelancer: " : "Part freelance : "}
                {formatEurCents(bundle.pricing.freelancerFeeShareCents, locale)}
              </div>
              <div className="text-[#6B7290] font-mono text-[11px]">
                Mode : {seq.feeBearer} ·{" "}
                {isEn
                  ? "Calculated on total agreement value (excl. VAT)"
                  : "Calculé sur la valeur totale HT de l'accord"}
              </div>
            </div>

            <div className="p-4 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-sm space-y-1.5">
              <div className="font-mono uppercase text-[#E85D3D] font-semibold">
                {isEn
                  ? "Cryptographic Contract Proof"
                  : "Empreinte Immuable SHA-256"}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="font-mono tabular-nums text-xs text-[#1F2440] font-semibold"
                  title={currentVersion?.contentHash}
                >
                  {truncatedHash}
                </span>
                {currentVersion?.contentHash && (
                  <CopyButton
                    value={currentVersion.contentHash}
                    locale={locale}
                    size="xs"
                    variant="default"
                    label={isEn ? "Hash" : "Hash"}
                    copiedLabel="✓"
                  />
                )}
              </div>
              <p className="text-[#6B7290] leading-snug">
                {isEn
                  ? "Any scope or milestone edit creates a new numbered version requiring fresh client consent."
                  : "Toute révision du périmètre génère une nouvelle version numérotée soumise à votre accord."}
              </p>
            </div>
          </div>

          {/* Deliverable Scope & Optional Version History */}
          <div className="p-4 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-sm text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono uppercase text-[#6B7290] font-semibold">
                {isEn
                  ? `Contractual Deliverable Scope (Version v${seq.currentVersion})`
                  : `Périmètre contractuel & Livrables attendus (Version v${seq.currentVersion})`}
              </div>
              {bundle.versions.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowVersionHistory((v) => !v)}
                  className="inline-flex items-center gap-1 font-mono text-[11px] uppercase text-[#E85D3D] hover:underline"
                >
                  <History className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {showVersionHistory
                      ? isEn
                        ? "Hide version history"
                        : "Masquer l'historique des versions"
                      : isEn
                        ? `Compare versions (${bundle.versions.length})`
                        : `Voir l'historique des versions (${bundle.versions.length})`}
                  </span>
                </button>
              )}
            </div>
            <p className="text-sm text-[#1F2440] leading-relaxed">
              {seq.deliverableScope}
            </p>
            <div className="font-mono tabular-nums text-[11px] text-[#6B7290] break-all">
              SHA-256 (v{seq.currentVersion}) : {currentVersion?.contentHash}
            </div>

            {showVersionHistory && bundle.versions.length > 1 && (
              <div className="pt-3 mt-2 border-t border-[#1F2440]/15 space-y-2">
                {bundle.versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="p-2.5 bg-white border border-[#E0D7C9] rounded-sm flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]"
                  >
                    <div>
                      <strong>Version v{ver.versionNumber}</strong> ·{" "}
                      {ver.acceptedAt
                        ? isEn
                          ? `Accepted by ${ver.acceptedByName} (${formatDateTimeLocale(ver.acceptedAt, locale)})`
                          : `Acceptée par ${ver.acceptedByName} (${formatDateTimeLocale(ver.acceptedAt, locale)})`
                        : isEn
                          ? "Awaiting acceptance"
                          : "En attente d'acceptation"}
                    </div>
                    <span className="text-[#6B7290] tabular-nums">
                      {ver.contentHash.slice(0, 12)}…
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Reassuring Collapsible Buyer Protection Card */}
        <section
          data-testid="client-protection-explainer"
          className="bg-white border border-[#1F2440]/20 rounded-sm overflow-hidden shadow-[0_1px_2px_rgba(31,36,64,0.04)]"
        >
          <button
            type="button"
            aria-expanded={protectionOpen}
            onClick={() => setProtectionOpen((prev) => !prev)}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#FAF6F0]/60 transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-sm bg-emerald-950/10 border border-emerald-700/30 text-emerald-900 inline-flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-emerald-900 font-semibold">
                  {isEn
                    ? "Bilateral Buyer & Provider Protection"
                    : "Garantie Client & Cadre Bilatéral"}
                </div>
                <h2 className="font-editorial text-xl text-[#1F2440]">
                  {isEn
                    ? "How your Tango Séquestre protection works"
                    : "Comment fonctionne votre protection Tango Séquestre"}
                </h2>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase text-[#6B7290] shrink-0">
              <span className="hidden sm:inline">
                {protectionOpen
                  ? isEn
                    ? "Collapse"
                    : "Réduire"
                  : isEn
                    ? "Read details"
                    : "Lire le détail"}
              </span>
              {protectionOpen ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </span>
          </button>

          {protectionOpen && (
            <div className="px-6 pb-6 pt-2 border-t border-[#1F2440]/10 space-y-4">
              <p className="text-sm text-[#1F2440]/85 leading-relaxed">
                {isEn
                  ? "No account creation is required. Funds remain ring-fenced milestone by milestone and are released only upon your explicit approval against the agreed binary acceptance criteria — or upon documented human mediation if a disagreement arises."
                  : "Aucun compte à créer. Vos fonds restent cantonnés jalon par jalon et ne sont débloqués qu'à votre validation explicite des critères d'acceptation convenus — ou sur décision humaine motivée en cas de désaccord."}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
                <div className="p-3.5 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm space-y-1">
                  <div className="font-mono uppercase font-semibold text-[#1F2440] flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#E85D3D]" aria-hidden="true" />
                    {isEn
                      ? "1. Ring-Fenced Per Milestone"
                      : "1. Cantonnement par jalon"}
                  </div>
                  <p className="text-[#6B7290] leading-relaxed">
                    {isEn
                      ? "Funds are ring-fenced against each milestone through an EU-licensed PSP safeguarding model—Tango never holds third-party funds on its own balance sheet."
                      : "Les fonds sont affectés jalon par jalon selon un modèle de cantonnement auprès d'un PSP européen agréé — jamais sur le bilan de Tango."}
                  </p>
                </div>

                <div className="p-3.5 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm space-y-1">
                  <div className="font-mono uppercase font-semibold text-[#1F2440] flex items-center gap-1.5">
                    <FileCheck2 className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    {isEn
                      ? "2. Release on Your Sign-Off"
                      : "2. Déblocage sur votre accord"}
                  </div>
                  <p className="text-[#6B7290] leading-relaxed">
                    {isEn
                      ? "Before any payout, the freelancer submits verifiable deliverables and links mapped to each criterion. You approve release or request targeted revisions in one click."
                      : "Avant tout versement, le freelance dépose ses livrables et preuves en regard de chaque critère. Vous approuvez la libération ou demandez une révision ciblée en un clic."}
                  </p>
                </div>

                <div className="p-3.5 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm space-y-1">
                  <div className="font-mono uppercase font-semibold text-[#1F2440] flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5 text-[#1F2440]" aria-hidden="true" />
                    {isEn
                      ? "3. Human Dispute Mediation"
                      : "3. Médiation humaine dédiée"}
                  </div>
                  <p className="text-[#6B7290] leading-relaxed">
                    {isEn
                      ? "If a blocking discrepancy occurs, opening a dispute freezes the milestone's funds immediately. Tango never allows AI to decide financial disputes — only human Operations staff review evidence."
                      : "En cas d'écart bloquant, l'ouverture d'un litige gèle immédiatement le jalon. Aucune IA n'est autorisée à trancher : seule l'équipe humaine Opérations statue sur preuves contradictoires."}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* STEP 1: Explicit Agreement Acceptance */}
        {!currentVersion?.acceptedAt && (
          <section
            id="section-acceptance"
            data-testid="client-acceptance-section"
            className="bg-white border-2 border-[#E85D3D] p-6 md:p-8 rounded-sm shadow-[0_6px_18px_-6px_rgba(31,36,64,0.10)] space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="font-mono text-xs uppercase text-[#E85D3D] font-semibold">
                  {isEn
                    ? `Step 1 · Accept Agreement Version v${seq.currentVersion}`
                    : `Étape 1 · Accepter l'accord Version v${seq.currentVersion}`}
                </span>
                <h2 className="font-editorial text-2xl md:text-3xl mt-1">
                  {isEn
                    ? "Explicit Acceptance of Scope, Milestones & Acceptance Criteria"
                    : "Validation explicite du périmètre, des jalons et des critères d'acceptation"}
                </h2>
              </div>
              <span className="font-mono tabular-nums text-xs px-2.5 py-1 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm text-[#6B7290]">
                SHA-256 : {currentVersion?.contentHash.slice(0, 10)}…
              </span>
            </div>

            {seq.currentVersion > 1 && (
              <div className="p-3.5 bg-[#F2B880]/20 border border-[#E85D3D]/40 rounded-sm text-xs font-mono text-[#1F2440]">
                {isEn
                  ? `Notice: Material terms were updated in Version v${seq.currentVersion}. Previous version acceptance remains preserved in the audit log, and explicit re-acceptance is required before new funding or release.`
                  : `Information : Les termes contractuels ont été révisés en Version v${seq.currentVersion}. Votre signature précédente reste archivée au journal d'audit, et votre validation explicite de la v${seq.currentVersion} est requise pour poursuivre.`}
              </div>
            )}

            <form onSubmit={handleAcceptAgreement} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="client-accept-name"
                    className="block text-xs font-mono uppercase mb-1.5 text-[#1F2440]"
                  >
                    {isEn
                      ? "Signatory Full Name"
                      : "Nom complet du signataire"}
                  </label>
                  <input
                    id="client-accept-name"
                    type="text"
                    required
                    data-testid="client-accept-name-input"
                    value={acceptedByName}
                    onChange={(e) => setAcceptedByName(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#1F2440]/30 focus:border-[#1F2440] text-sm rounded-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="client-accept-email"
                    className="block text-xs font-mono uppercase mb-1.5 text-[#1F2440]"
                  >
                    {isEn
                      ? "Business Email Address"
                      : "Adresse e-mail professionnelle"}
                  </label>
                  <input
                    id="client-accept-email"
                    type="email"
                    required
                    data-testid="client-accept-email-input"
                    value={acceptedByEmail}
                    onChange={(e) => setAcceptedByEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#1F2440]/30 focus:border-[#1F2440] text-sm rounded-sm"
                  />
                </div>
              </div>

              <label className="flex items-start gap-3 p-4 bg-[#FAF6F0] border border-[#1F2440]/20 hover:border-[#1F2440]/45 rounded-sm cursor-pointer text-xs leading-relaxed transition-colors">
                <input
                  type="checkbox"
                  data-testid="client-accept-checkbox"
                  checked={explicitCheckbox}
                  onChange={(e) => setExplicitCheckbox(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#E85D3D] shrink-0"
                />
                <span>
                  {isEn
                    ? `I explicitly accept Agreement Version v${seq.currentVersion} with ${studioName}, its milestone schedule (${formatEurCents(seq.totalAmountCents, locale)}), and its binary acceptance criteria.`
                    : `J'accepte explicitement la version v${seq.currentVersion} de cet accord de séquestre avec ${studioName}, son échéancier (${formatEurCents(seq.totalAmountCents, locale)}) et ses critères d'acceptation binaires.`}
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="submit"
                  data-testid="client-accept-submit-btn"
                  disabled={busy}
                  className="tango-btn-press inline-flex items-center gap-2 px-6 py-3 bg-[#E85D3D] hover:bg-[#d14e30] disabled:opacity-60 text-white font-mono text-xs uppercase tracking-wider rounded-sm transition-colors"
                >
                  {pendingActionKey === "accept_agreement" && (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  )}
                  <span>
                    {isEn
                      ? `Accept Agreement v${seq.currentVersion} →`
                      : `Accepter l'accord v${seq.currentVersion} →`}
                  </span>
                </button>
                <span className="text-[11px] font-mono text-[#6B7290]">
                  {isEn
                    ? "Recorded in immutable audit trail with SHA-256 snapshot"
                    : "Horodaté au journal d'audit immuable avec empreinte SHA-256"}
                </span>
              </div>
            </form>
          </section>
        )}

        {/* STEP 2: Polished Deterministic Card / SEPA Funding Simulator */}
        {currentVersion?.acceptedAt && bundle.nextFundingRequest && (
          <section
            id="section-funding"
            data-testid="client-funding-section"
            className="bg-white border-2 border-[#1F2440] p-6 md:p-8 rounded-sm shadow-[0_6px_18px_-6px_rgba(31,36,64,0.10)] space-y-6"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#1F2440]/15">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 font-mono text-xs uppercase text-[#E85D3D] font-semibold">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isEn
                      ? "Step 2 · Test Mode Payment Methods (Cards & SEPA Transfers)"
                      : "Étape 2 · Moyens de paiement de test (Cartes & Virements SEPA)"}
                  </span>
                </div>
                <h2 className="font-editorial text-2xl md:text-3xl">
                  {isEn
                    ? bundle.nextFundingRequest.explanationEn
                    : bundle.nextFundingRequest.explanationFr}
                </h2>
              </div>
              <div className="bg-[#FAF6F0] border border-[#E0D7C9] px-4 py-3 rounded-sm text-left md:text-right shrink-0">
                <div className="text-[10px] font-mono uppercase text-[#6B7290]">
                  {isEn ? "Tranche to Secure Now" : "Tranche à sécuriser"}
                </div>
                <div className="font-mono tabular-nums text-2xl font-bold text-[#E85D3D]">
                  {formatEurCents(bundle.nextFundingRequest.amountCents, locale)}
                </div>
              </div>
            </div>

            <div className="p-3.5 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-sm text-xs text-[#1F2440] leading-relaxed flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#1F2440] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <strong>
                  {isEn
                    ? "Test Mode Payment Rails:"
                    : "Moyens de paiement Mode Test :"}
                </strong>{" "}
                {isEn
                  ? "Use a test card or test SEPA transfer below to authorize this milestone tranche, or test declined/expired payment resilience."
                  : "Sélectionnez une carte ou un virement SEPA de test ci-dessous pour provisionner ce jalon, ou testez la résilience face à un refus bancaire."}
              </div>
            </div>

            {/* Group A: Settlement Success Scenarios */}
            <div className="space-y-2.5">
              <div className="text-[11px] font-mono uppercase tracking-wider text-emerald-900 font-semibold">
                {isEn
                  ? "A · Settlement Scenarios (Funds Secured via Signed Webhook)"
                  : "A · Scénarios de règlement valide (Provisionnement confirmé par webhook signé)"}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="p-4 bg-emerald-950/[0.04] border border-emerald-800/30 rounded-sm flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-emerald-950">
                        <CreditCard className="w-4 h-4 text-emerald-800" aria-hidden="true" />
                        {isEn ? "Instant Business Card" : "Carte Bancaire Instantanée"}
                      </span>
                      <StatusBadge label="3DS · INSTANT" tone="success" />
                    </div>
                    <p className="text-xs text-[#6B7290] leading-snug">
                      {isEn
                        ? "Immediate authorization + signed PSP webhook → posts balanced FUNDING_CONFIRMED ledger entry immediately."
                        : "Autorisation immédiate + webhook PSP signé → écriture comptable FUNDING_CONFIRMED instantanée."}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="simulate-card-success-btn"
                    disabled={busy}
                    onClick={() => handleSimulateFunding("CARD_SUCCESS")}
                    className="tango-btn-press w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-xs font-mono uppercase rounded-sm transition-colors"
                  >
                    {pendingActionKey === "funding:CARD_SUCCESS" && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    )}
                    <span>
                      {isEn
                        ? "Pay with Test Card (Instant)"
                        : "Régler par Carte de Test (Immédiat)"}
                    </span>
                  </button>
                </div>

                <div className="p-4 bg-[#FAF6F0] border border-[#1F2440]/25 rounded-sm flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-[#1F2440]">
                        <Landmark className="w-4 h-4 text-[#1F2440]" aria-hidden="true" />
                        {isEn ? "SEPA Credit / Debit" : "Virement / Prélèvement SEPA"}
                      </span>
                      <StatusBadge label="SEPA · CLEARED" tone="info" />
                    </div>
                    <p className="text-xs text-[#6B7290] leading-snug">
                      {isEn
                        ? "Initiates interbank SEPA transfer in PENDING state, then delivers settlement confirmation webhook."
                        : "Initie l'ordre SEPA en état PENDING puis délivre le webhook signé de compensation bancaire."}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="simulate-sepa-success-btn"
                    disabled={busy}
                    onClick={() =>
                      handleSimulateFunding("SEPA_PENDING_THEN_SUCCESS")
                    }
                    className="tango-btn-press w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#1F2440] hover:bg-[#E85D3D] disabled:opacity-60 text-white text-xs font-mono uppercase rounded-sm transition-colors"
                  >
                    {pendingActionKey === "funding:SEPA_PENDING_THEN_SUCCESS" && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    )}
                    <span>
                      {isEn
                        ? "Pay with Test SEPA Transfer"
                        : "Régler par Virement SEPA de Test"}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Group B: Pending Webhook, Declined & Expired Resilience Scenarios */}
            <div className="space-y-2.5 pt-2 border-t border-[#1F2440]/10">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#6B7290] font-semibold">
                {isEn
                  ? "B · Pending Webhook & Declined / Expired Resilience Scenarios"
                  : "B · Scénarios transitoires (Webhook en attente) & Tests de refus / reprise"}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  data-testid="simulate-sepa-pending-btn"
                  disabled={busy}
                  onClick={() => handleSimulateFunding("SEPA_PENDING")}
                  className="tango-btn-press p-3 text-left bg-[#FAF6F0] hover:bg-[#F2B880]/20 border border-[#1F2440]/25 rounded-sm space-y-1 transition-colors disabled:opacity-60"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] uppercase font-bold text-[#1F2440]">
                    <span>
                      {isEn ? "Pending Webhook" : "SEPA Attente Webhook"}
                    </span>
                    {pendingActionKey === "funding:SEPA_PENDING" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 text-[#6B7290]" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#6B7290] leading-snug">
                    {isEn
                      ? "Stays PENDING (0 € safeguarded until settlement)"
                      : "Reste PENDING (0 € sécurisé avant compensation)"}
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="simulate-card-failure-btn"
                  disabled={busy}
                  onClick={() => handleSimulateFunding("CARD_FAILURE")}
                  className="tango-btn-press p-3 text-left bg-white hover:bg-[#E85D3D]/10 border border-[#E85D3D]/60 rounded-sm space-y-1 transition-colors disabled:opacity-60"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] uppercase font-bold text-[#E85D3D]">
                    <span>
                      {isEn ? "Test Card Declined" : "Carte de Test Refusée (3DS)"}
                    </span>
                    {pendingActionKey === "funding:CARD_FAILURE" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#6B7290] leading-snug">
                    {isEn
                      ? "Declined 3DS — tests clean retry recovery"
                      : "Refus émetteur — permet de tester la reprise"}
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="simulate-sepa-failure-btn"
                  disabled={busy}
                  onClick={() => handleSimulateFunding("SEPA_FAILURE")}
                  className="tango-btn-press p-3 text-left bg-white hover:bg-[#E85D3D]/10 border border-[#E85D3D]/40 rounded-sm space-y-1 transition-colors disabled:opacity-60"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] uppercase font-bold text-[#9e2a10]">
                    <span>
                      {isEn ? "SEPA Declined" : "Rejet Bancaire SEPA"}
                    </span>
                    {pendingActionKey === "funding:SEPA_FAILURE" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#6B7290] leading-snug">
                    {isEn
                      ? "R-transaction rejection — zero ledger mutation"
                      : "Rejet interbancaire — aucun mouvement comptable"}
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="simulate-expired-session-btn"
                  disabled={busy}
                  onClick={() => handleSimulateFunding("EXPIRED_SESSION")}
                  className="tango-btn-press p-3 text-left bg-white hover:bg-[#FAF6F0] border border-[#1F2440]/35 rounded-sm space-y-1 transition-colors disabled:opacity-60"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] uppercase font-bold text-[#1F2440]">
                    <span>
                      {isEn
                        ? "Test Expired Checkout"
                        : "Session expirée (Test)"}
                    </span>
                    {pendingActionKey === "funding:EXPIRED_SESSION" && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#6B7290] leading-snug">
                    {isEn
                      ? "Checkout timeout — leaves tranche open for retry"
                      : "Expiration fenêtre PSP — tranche toujours ouverte"}
                  </p>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Payment History & Webhook Idempotency Replay */}
        {bundle.payments.length > 0 && (
          <section className="bg-white border border-[#1F2440]/20 p-6 rounded-sm shadow-[0_1px_2px_rgba(31,36,64,0.04)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-mono text-xs uppercase text-[#E85D3D] font-semibold">
                  {isEn
                    ? "Payment Activity & Webhook Log"
                    : "Activité de Paiement & Webhooks"}
                </span>
                <h3 className="font-editorial text-xl">
                  {isEn
                    ? `Funding Attempts (${bundle.payments.length})`
                    : `Tentatives de provisionnement (${bundle.payments.length})`}
                </h3>
              </div>
              <button
                type="button"
                data-testid="replay-last-webhook-btn"
                disabled={busy}
                onClick={handleReplayWebhook}
                className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF6F0] border border-[#1F2440]/30 hover:border-[#1F2440] text-xs font-mono uppercase rounded-sm transition-colors disabled:opacity-60"
              >
                {pendingActionKey === "replay_webhook" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-[#1F2440]" aria-hidden="true" />
                )}
                <span>
                  {isEn
                    ? "Replay Last Webhook (Idempotency Check)"
                    : "Rejouer le dernier webhook PSP (Test d'idempotence)"}
                </span>
              </button>
            </div>

            <div className="divide-y divide-[#1F2440]/10 text-xs font-mono">
              {bundle.payments.map((pay) => (
                <div
                  key={pay.id}
                  data-testid={`client-payment-row-${pay.status}`}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong>{pay.method}</strong>
                      <span className="text-[#6B7290]">({pay.scenario})</span>
                      <span>·</span>
                      <span className="tabular-nums font-bold text-[#1F2440]">
                        {formatEurCents(pay.amountCents, locale)}
                      </span>
                      {pay.failureReason && (
                        <span className="text-[#E85D3D]">
                          — {pay.failureReason}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#6B7290] tabular-nums">
                      Ref: {pay.providerReference} ·{" "}
                      {formatDateTimeLocale(pay.createdAt, locale)}
                    </div>
                  </div>
                  <StatusBadge
                    label={pay.status}
                    tone={
                      pay.status === "SUCCEEDED"
                        ? "success"
                        : pay.status === "FAILED" || pay.status === "EXPIRED"
                          ? "danger"
                          : "warning"
                    }
                  />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* STEP 3 & 4: Milestones, Deliverables Review & Acceptance / Change Requests */}
        <section
          id="section-milestones"
          className="bg-white border border-[#1F2440]/20 p-6 md:p-8 rounded-sm shadow-[0_1px_2px_rgba(31,36,64,0.04)] space-y-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <span className="font-mono text-xs uppercase text-[#E85D3D] font-semibold">
                {isEn
                  ? "Steps 3 & 4 · Milestones, Deliverables & Client Sign-Off"
                  : "Étapes 3 & 4 · Jalons, Livrables & Validation Client"}
              </span>
              <h2 className="font-editorial text-2xl md:text-3xl mt-1">
                {isEn
                  ? "Review Submitted Evidence, Approve Release or Request Revisions"
                  : "Vérifiez les preuves soumises, approuvez la libération ou demandez des modifications"}
              </h2>
            </div>
            <span className="font-mono tabular-nums text-xs text-[#6B7290]">
              {releasedMilestonesCount}/{bundle.milestones.length}{" "}
              {isEn ? "released" : "libéré(s)"}
            </span>
          </div>

          <div className="space-y-5">
            {bundle.milestones.map((ms) => {
              const msDeliverables = bundle.deliverables.filter(
                (d) => d.milestoneId === ms.id && !d.isDraft
              );
              const latestDeliv = msDeliverables[0];
              const msFundedPct =
                ms.amountCents > 0
                  ? Math.min(100, (ms.fundedCents / ms.amountCents) * 100)
                  : 0;
              const msReleasedPct =
                ms.amountCents > 0
                  ? Math.min(100, (ms.releasedCents / ms.amountCents) * 100)
                  : 0;
              const isActionable = ms.status === "SUBMITTED" && !ms.isDisputed;

              return (
                <div
                  key={ms.id}
                  data-testid={`client-milestone-card-${ms.orderIndex}`}
                  className={`p-5 md:p-6 rounded-sm space-y-4 transition-colors ${
                    isActionable
                      ? "bg-[#FAF6F0] border-2 border-[#E85D3D]"
                      : ms.status === "RELEASED"
                        ? "bg-[#FAF6F0]/70 border border-emerald-800/30"
                        : "bg-[#FAF6F0] border border-[#1F2440]/20"
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums text-xs font-bold uppercase px-2.5 py-0.5 bg-[#1F2440] text-white rounded-sm">
                          {isEn
                            ? `Milestone ${ms.orderIndex}`
                            : `Jalon ${ms.orderIndex}`}
                        </span>
                        <span
                          data-testid={`client-ms-status-${ms.orderIndex}`}
                          className="font-mono text-xs uppercase px-2 py-0.5 border border-[#1F2440]/30 bg-white rounded-sm"
                        >
                          {ms.status}
                        </span>
                        <span className="text-xs font-medium text-[#6B7290]">
                          · {formatMilestoneHumanStatus(ms.status, isEn)}
                        </span>
                        {ms.isDisputed && (
                          <StatusBadge
                            label={
                              isEn ? "DISPUTE IN PROGRESS" : "LITIGE EN COURS"
                            }
                            tone="danger"
                          />
                        )}
                      </div>
                      <h3 className="font-semibold text-base sm:text-lg text-[#1F2440] pt-0.5">
                        {ms.label}
                      </h3>
                      <p className="text-xs text-[#6B7290] leading-relaxed">
                        {ms.description}
                      </p>
                      {(ms.dueRule || ms.dueDate) && (
                        <div className="text-[11px] font-mono text-[#6B7290] pt-0.5">
                          {isEn ? "Schedule:" : "Échéance :"} {ms.dueRule}
                          {ms.dueDate ? ` (${ms.dueDate})` : ""}
                        </div>
                      )}
                    </div>

                    <div className="text-left md:text-right font-mono tabular-nums space-y-1 shrink-0">
                      <div className="text-xl font-bold text-[#1F2440]">
                        {formatEurCents(ms.amountCents, locale)}
                      </div>
                      <div className="text-[11px] text-[#6B7290]">
                        {isEn ? "Funded:" : "Provisionné :"}{" "}
                        {formatEurCents(ms.fundedCents, locale)} ·{" "}
                        {isEn ? "Released:" : "Libéré :"}{" "}
                        {formatEurCents(ms.releasedCents, locale)}
                      </div>
                      <div className="w-full md:w-44 h-1.5 bg-[#1F2440]/10 rounded-full overflow-hidden ml-auto">
                        <div
                          style={{
                            width: `${msReleasedPct > 0 ? msReleasedPct : msFundedPct}%`,
                          }}
                          className={`h-full transition-all ${
                            msReleasedPct >= 100
                              ? "bg-emerald-600"
                              : "bg-[#1F2440]"
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Acceptance criteria */}
                  <div className="text-xs space-y-1.5 bg-white/80 border border-[#E0D7C9] p-3.5 rounded-sm">
                    <div className="font-mono uppercase text-[11px] text-[#6B7290] font-semibold">
                      {isEn
                        ? "Binary Acceptance Criteria:"
                        : "Critères d'acceptation binaires convenus :"}
                    </div>
                    <ul className="space-y-1">
                      {ms.acceptanceCriteriaJson.map((c, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 text-[#1F2440]"
                        >
                          <span className="font-mono text-[#E85D3D] font-bold shrink-0">
                            {idx + 1}.
                          </span>
                          <span>{c}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {ms.lastChangeRequestReason && (
                    <div
                      data-testid={`client-ms-revision-reason-${ms.orderIndex}`}
                      className="p-3.5 bg-[#E85D3D]/10 border border-[#E85D3D]/40 rounded-sm text-xs font-mono"
                    >
                      <strong>
                        {isEn
                          ? "Latest revision note:"
                          : "Dernier motif de révision :"}
                      </strong>{" "}
                      {ms.lastChangeRequestReason}
                    </div>
                  )}

                  {/* Submitted Deliverable Evidence */}
                  {latestDeliv && (
                    <div
                      data-testid={`client-deliverable-box-${ms.orderIndex}`}
                      className="p-4 sm:p-5 bg-white border border-[#1F2440]/25 rounded-sm space-y-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono pb-2 border-b border-[#1F2440]/10">
                        <strong className="text-[#E85D3D] uppercase inline-flex items-center gap-1.5">
                          <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                          {isEn
                            ? `Submitted Deliverable (${msDeliverables.length > 1 ? `Submission #${msDeliverables.length}` : "Latest"})`
                            : `Livrable soumis (${msDeliverables.length > 1 ? `Version #${msDeliverables.length}` : "Dernier dépôt"})`}
                        </strong>
                        <span className="text-[#6B7290] tabular-nums">
                          {formatDateTimeLocale(
                            latestDeliv.submittedAt,
                            locale
                          )}
                        </span>
                      </div>

                      <p className="text-sm text-[#1F2440] leading-relaxed">
                        {latestDeliv.message}
                      </p>

                      {latestDeliv.checklistEvidenceJson.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="font-mono text-[11px] uppercase text-[#6B7290] font-semibold">
                            {isEn
                              ? "Evidence per acceptance criterion:"
                              : "Preuves déposées par critère :"}
                          </div>
                          {latestDeliv.checklistEvidenceJson.map((ev, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 bg-[#FAF6F0] border border-[#1F2440]/10 rounded-sm font-mono flex items-start gap-2"
                            >
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                              <div>
                                <strong>{ev.criterion}</strong> —{" "}
                                <span className="text-[#1F2440]/85">
                                  {ev.evidenceNote}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {latestDeliv.externalLinksJson.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="font-mono text-[11px] uppercase text-[#6B7290] font-semibold">
                            {isEn
                              ? "Deliverable Links & Previews:"
                              : "Liens de vérification & livrables :"}
                          </div>
                          <div className="flex flex-wrap gap-2 font-mono">
                            {latestDeliv.externalLinksJson.map((lnk, idx) => (
                              <a
                                key={idx}
                                href={lnk.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF6F0] hover:bg-[#1F2440] text-[#1F2440] hover:text-[#FAF6F0] border border-[#1F2440]/25 rounded-sm transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-[#E85D3D]" aria-hidden="true" />
                                <span>{lnk.label}</span>
                                <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}

                      {latestDeliv.filesJson && latestDeliv.filesJson.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono text-[#6B7290]">
                          <span>
                            {isEn ? "Attached files:" : "Pièces jointes :"}
                          </span>
                          {latestDeliv.filesJson.map((file, idx) => (
                            <span
                              key={idx}
                              className="px-2 py-0.5 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm text-[#1F2440]"
                            >
                              {file.originalFilename}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Approve or Request Changes Controls when SUBMITTED */}
                  {isActionable && (
                    <div
                      data-testid={`client-approval-controls-${ms.orderIndex}`}
                      className="p-4 sm:p-5 bg-white border-2 border-[#1F2440] rounded-sm space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="font-mono text-xs font-bold uppercase text-emerald-900">
                            {isEn
                              ? "Deliverable ready for your sign-off"
                              : "Livrable prêt pour votre décision"}
                          </div>
                          <p className="text-xs text-[#6B7290]">
                            {isEn
                              ? `Approving releases ${formatEurCents(ms.fundedCents || ms.amountCents, locale)} to ${studioName} via balanced double-entry instruction.`
                              : `L'approbation déclenche la libération de ${formatEurCents(ms.fundedCents || ms.amountCents, locale)} vers ${studioName} en partie double.`}
                          </p>
                        </div>

                        <button
                          type="button"
                          data-testid={`approve-milestone-btn-${ms.orderIndex}`}
                          disabled={busy}
                          onClick={() =>
                            handleApproveMilestone(ms.id, ms.orderIndex)
                          }
                          className="tango-btn-press shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-emerald-800 hover:bg-emerald-900 disabled:opacity-60 text-white text-xs font-mono uppercase rounded-sm transition-colors"
                        >
                          {pendingActionKey === `approve:${ms.id}` ? (
                            <Loader2
                              className="w-3.5 h-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          )}
                          <span>
                            {isEn
                              ? `Approve Milestone ${ms.orderIndex} & Release →`
                              : `Approuver le Jalon ${ms.orderIndex} & Libérer les fonds →`}
                          </span>
                        </button>
                      </div>

                      <div className="pt-3.5 border-t border-[#1F2440]/15 space-y-2">
                        <label
                          htmlFor={`change-reason-${ms.orderIndex}`}
                          className="block text-xs font-mono uppercase text-[#1F2440]"
                        >
                          {isEn
                            ? "Or Request Constructive Revisions (Reason Required)"
                            : "Ou demander des modifications ciblées (Motif obligatoire)"}
                        </label>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            id={`change-reason-${ms.orderIndex}`}
                            type="text"
                            data-testid={`change-reason-input-${ms.orderIndex}`}
                            value={changeReasonByMs[ms.id] ?? ""}
                            onChange={(e) =>
                              setChangeReasonByMs({
                                ...changeReasonByMs,
                                [ms.id]: e.target.value,
                              })
                            }
                            placeholder={
                              isEn
                                ? "Specify which acceptance criterion needs adjustment..."
                                : "Précisez quel critère d'acceptation nécessite une correction..."
                            }
                            className="flex-1 px-3.5 py-2 border border-[#1F2440]/30 focus:border-[#1F2440] text-xs rounded-sm"
                          />
                          <button
                            type="button"
                            data-testid={`request-changes-btn-${ms.orderIndex}`}
                            disabled={busy}
                            onClick={() =>
                              handleRequestChanges(ms.id, ms.orderIndex)
                            }
                            className="tango-btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-[#E85D3D] text-[#E85D3D] hover:bg-[#E85D3D] hover:text-white disabled:opacity-60 text-xs font-mono uppercase rounded-sm transition-colors"
                          >
                            {pendingActionKey === `changes:${ms.id}` && (
                              <Loader2
                                className="w-3.5 h-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            )}
                            <span>
                              {isEn
                                ? "Request Changes"
                                : "Demander des modifications"}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1 text-[11px] font-mono text-[#6B7290]">
                        <span>
                          {isEn
                            ? "Funds stay safeguarded while revisions are in progress."
                            : "Les fonds restent intégralement protégés pendant les révisions."}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setDisputeMilestoneId(ms.id);
                            scrollToSection("section-dispute");
                          }}
                          className="text-[#6B7290] hover:text-[#E85D3D] underline"
                        >
                          {isEn
                            ? "Blocking disagreement? Open mediation ↓"
                            : "Désaccord bloquant ? Ouvrir une médiation ↓"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Dispute & Freeze Protection Section */}
        <section
          id="section-dispute"
          data-testid="client-dispute-section"
          className="bg-white border border-[#1F2440]/20 p-6 md:p-8 rounded-sm shadow-[0_1px_2px_rgba(31,36,64,0.04)] space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="font-mono text-xs uppercase text-[#E85D3D] font-semibold">
                {isEn
                  ? "Human Mediation & Freeze Protection"
                  : "Ouverture de Litige & Gel Conservatoire"}
              </span>
              <h2 className="font-editorial text-2xl mt-1">
                {isEn
                  ? "Open a Dispute for Human Operations Review"
                  : "Ouvrir un litige pour revue contradictoire par l'équipe Opérations"}
              </h2>
              <p className="text-xs text-[#6B7290] mt-1 max-w-2xl">
                {isEn
                  ? "Use regular revision requests above for normal feedback. Open a formal dispute only if work cannot converge — disputed funds are frozen immediately until human review."
                  : "Privilégiez la demande de révision ci-dessus pour les retours normaux. N'ouvrez un litige formel qu'en cas de blocage persistant : les fonds du jalon sont alors gelés jusqu'à décision humaine."}
              </p>
            </div>
            <StatusBadge
              label={
                isEn
                  ? "100% Human Review · No AI Ruling"
                  : "Revue 100 % Humaine · Zéro Décision IA"
              }
              tone="info"
            />
          </div>

          {/* Existing Disputes Status List if any */}
          {bundle.disputes.length > 0 && (
            <div className="space-y-2.5">
              {bundle.disputes.map((d) => (
                <div
                  key={d.id}
                  className="p-4 bg-[#FAF6F0] border border-[#E85D3D]/35 rounded-sm space-y-1.5 text-xs font-mono"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong>
                      {isEn ? "Dispute" : "Litige"} #{d.id.slice(0, 8)} ·{" "}
                      {d.openedByName}
                    </strong>
                    <StatusBadge
                      label={
                        d.resolutionOutcome
                          ? `${d.status} · ${d.resolutionOutcome}`
                          : d.status
                      }
                      tone={
                        d.status === "RESOLVED" || d.status === "CLOSED"
                          ? "success"
                          : "danger"
                      }
                    />
                  </div>
                  <div className="text-[#1F2440] font-sans">{d.reason}</div>
                  {d.resolutionExplanation && (
                    <div className="p-2.5 bg-white border border-emerald-700/30 text-emerald-950 rounded-sm">
                      <strong>
                        {isEn
                          ? "Operations Decision:"
                          : "Décision motivée Opérations :"}
                      </strong>{" "}
                      {d.resolutionExplanation}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleOpenDispute} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="client-dispute-ms"
                  className="block text-xs font-mono uppercase mb-1.5"
                >
                  {isEn ? "Target Milestone" : "Jalon concerné"}
                </label>
                <select
                  id="client-dispute-ms"
                  data-testid="client-dispute-milestone-select"
                  value={disputeMilestoneId}
                  onChange={(e) => setDisputeMilestoneId(e.target.value)}
                  className="w-full px-3.5 py-2 border border-[#1F2440]/30 text-xs bg-white rounded-sm"
                >
                  {bundle.milestones.map((m) => (
                    <option key={m.id} value={m.id}>
                      {isEn ? `Milestone ${m.orderIndex}` : `Jalon ${m.orderIndex}`} —{" "}
                      {m.label} ({m.status})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="client-dispute-ev"
                  className="block text-xs font-mono uppercase mb-1.5"
                >
                  {isEn ? "Evidence Reference / Note" : "Pièce / Note de preuve"}
                </label>
                <input
                  id="client-dispute-ev"
                  type="text"
                  data-testid="client-dispute-evidence-input"
                  value={disputeEvidenceNote}
                  onChange={(e) => setDisputeEvidenceNote(e.target.value)}
                  className="w-full px-3.5 py-2 border border-[#1F2440]/30 text-xs rounded-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="client-dispute-reason"
                className="block text-xs font-mono uppercase mb-1.5"
              >
                {isEn
                  ? "Factual Dispute Description (Required)"
                  : "Motif circonstancié du litige (Obligatoire)"}
              </label>
              <textarea
                id="client-dispute-reason"
                rows={2}
                required
                data-testid="client-dispute-reason-input"
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder={
                  isEn
                    ? "Describe the factual discrepancy with the signed acceptance criteria..."
                    : "Décrivez l'écart factuel constaté par rapport aux critères d'acceptation..."
                }
                className="w-full px-3.5 py-2 border border-[#1F2440]/30 text-xs rounded-sm"
              />
            </div>

            <button
              type="submit"
              data-testid="client-open-dispute-btn"
              disabled={busy}
              className="tango-btn-press inline-flex items-center gap-2 px-4 py-2.5 border border-[#E85D3D] text-[#E85D3D] hover:bg-[#E85D3D] hover:text-white disabled:opacity-60 text-xs font-mono uppercase rounded-sm transition-colors"
            >
              {pendingActionKey === "open_dispute" && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>
                {isEn
                  ? "Open Dispute & Freeze Disputed Funds"
                  : "Ouvrir un litige & geler le jalon"}
              </span>
            </button>
          </form>
        </section>

        {/* Event Summary & Immutable Audit Trail */}
        <section
          id="section-audit"
          className="bg-white border border-[#1F2440]/20 p-6 rounded-sm shadow-[0_1px_2px_rgba(31,36,64,0.04)] space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-xs uppercase text-[#E85D3D] font-semibold">
                {isEn ? "Immutable Event History" : "Journal d'Audit Immuable"}
              </span>
              <h3 className="font-editorial text-xl">
                {isEn
                  ? `Chronological Activity (${bundle.auditLogs.length})`
                  : `Historique chronologique des événements (${bundle.auditLogs.length})`}
              </h3>
            </div>
            <span className="font-mono text-[11px] text-[#6B7290]">
              {isEn ? "Append-only bilateral log" : "Journal bilatéral inaltérable"}
            </span>
          </div>

          <div className="divide-y divide-[#1F2440]/10 text-xs font-mono max-h-72 overflow-y-auto pr-1">
            {bundle.auditLogs.map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span className="px-1.5 py-0.5 text-[10px] uppercase bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm text-[#1F2440] shrink-0">
                    {log.actorRole}
                  </span>
                  <span className="text-[#1F2440] leading-relaxed">
                    {isEn ? log.summaryEn : log.summaryFr}
                  </span>
                </div>
                <div className="text-[#6B7290] tabular-nums text-[11px] shrink-0">
                  {formatDateTimeLocale(log.createdAt, locale)}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
