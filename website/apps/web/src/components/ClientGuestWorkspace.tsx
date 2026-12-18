"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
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
  TangoLogo,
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

  const [protectionOpen, setProtectionOpen] = useState<boolean>(
    !currentVersion?.acceptedAt
  );
  const [showVersionHistory, setShowVersionHistory] = useState<boolean>(false);

  const [acceptedByName, setAcceptedByName] = useState(
    client?.name ?? "Marc Lefèvre"
  );
  const [acceptedByEmail, setAcceptedByEmail] = useState(
    client?.email ?? "marc.lefevre@lumiere-retail.fr"
  );
  const [explicitCheckbox, setExplicitCheckbox] = useState(false);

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
  const [showLwTestCards, setShowLwTestCards] = useState(false);
  const [lwVibanState, setLwVibanState] = useState<{
    intentId: string;
    escrowWalletId: string;
    grossChargeCents: number;
    principalAmountCents: number;
    clientFeeShareTtcCents: number;
    instructions: {
      iban: string;
      bic: string;
      beneficiaryName: string;
      reference: string;
      bankName?: string | null;
    };
  } | null>(null);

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
          ? "You can now proceed to milestone funding."
          : "Vous pouvez maintenant procéder au provisionnement sécurisé."
      );
    }
  };

  const handleLemonwayCardWebKit = async () => {
    const res = await callClientApi(
      {
        action: "create_lemonway_funding",
        rail: "CARD_CB",
        locale,
      },
      "lemonway:CARD_CB"
    );
    if (res && typeof res.hostedRedirectUrl === "string") {
      window.location.assign(res.hostedRedirectUrl);
    }
  };

  const handleLemonwayVirtualIban = async () => {
    const res = await callClientApi(
      {
        action: "create_lemonway_funding",
        rail: "SEPA_CREDIT_TRANSFER",
        locale,
      },
      "lemonway:SEPA_CREDIT_TRANSFER"
    );
    if (res && res.bankTransferInstructions) {
      const instr = res.bankTransferInstructions as {
        iban: string;
        bic: string;
        beneficiaryName: string;
        reference: string;
        bankName?: string | null;
      };
      setLwVibanState({
        intentId: String(res.intentId),
        escrowWalletId: String(res.escrowWalletId),
        grossChargeCents: Number(res.grossChargeCents ?? 0),
        principalAmountCents: Number(res.principalAmountCents ?? 0),
        clientFeeShareTtcCents: Number(res.clientFeeShareTtcCents ?? 0),
        instructions: instr,
      });
      const msg = isEn
        ? `Dedicated Lemonway Virtual IBAN (${instr.iban}) issued for safeguarded transfer.`
        : `IBAN virtuel dédié Lemonway (${instr.iban}) émis pour ce séquestre.`;
      setFeedback(msg);
      toast.success("Lemonway Sandbox · Virtual IBAN", msg);
    }
  };

  const handleSimulateLemonwayWireArrival = async () => {
    if (!lwVibanState) return;
    const res = await callClientApi(
      {
        action: "simulate_lemonway_wire_arrival",
        intentId: lwVibanState.intentId,
      },
      "lemonway:simulate_wire"
    );
    if (res) {
      setLwVibanState(null);
      const msg = isEn
        ? "Incoming SEPA wire settled via signed Lemonway Sandbox webhook (NotifCategory 10)."
        : "Réception du virement SEPA confirmée par webhook signé Lemonway Sandbox (Catégorie 10).";
      setFeedback(msg);
      toast.success("Lemonway Sandbox", msg);
    }
  };

  const handleSyncLemonwayFunding = async () => {
    if (!lwVibanState) return;
    await callClientApi(
      {
        action: "sync_lemonway_funding",
        intentId: lwVibanState.intentId,
      },
      "lemonway:sync_wire"
    );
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
            ? "No ledger entry posted — retry anytime."
            : "Aucune écriture comptable générée — relancez un règlement valide."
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
        ? `Milestone ${orderIndex} approved and release confirmed.`
        : `Jalon ${orderIndex} approuvé et instruction de libération confirmée.`;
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
      : releasedMilestonesCount > 0 &&
          submittedMilestones.length === 0 &&
          !hasPendingFunding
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
            ? `Consent on v${seq.currentVersion}`
            : `Validation de la v${seq.currentVersion}`,
        meta: `v${seq.currentVersion}`,
        status: step1Status,
      },
      {
        id: "secure-funding",
        label: isEn ? "2. Secured Funding" : "2. Financement",
        sublabel: hasPendingFunding
          ? isEn
            ? `Next: ${formatEurCents(bundle.nextFundingRequest!.amountCents, locale)}`
            : `Tranche : ${formatEurCents(bundle.nextFundingRequest!.amountCents, locale)}`
          : fundedCents > 0
            ? isEn
              ? "Ring-fenced in ledger"
              : "Alloué aux jalons"
            : isEn
              ? "After signature"
              : "Après signature",
        meta: formatEurCents(fundedCents, locale),
        status: step2Status,
      },
      {
        id: "deliverable-review",
        label: isEn ? "3. Deliverable Review" : "3. Revue livrables",
        sublabel: bundle.isDisputed
          ? isEn
            ? "Frozen · Human mediation"
            : "Gel · Médiation humaine"
          : submittedMilestones.length > 0
            ? isEn
              ? `${submittedMilestones.length} awaiting review`
              : `${submittedMilestones.length} livrable(s) à valider`
            : isCompleted
              ? isEn
                ? "All criteria verified"
                : "Critères validés"
              : isEn
                ? `By ${studioName}`
                : `Par ${studioName}`,
        meta: `${reviewedOrReleasedCount}/${bundle.milestones.length}`,
        status: step3Status,
      },
      {
        id: "milestone-release",
        label: isEn ? "4. Milestone Release" : "4. Déblocage",
        sublabel: isCompleted
          ? isEn
            ? "100% settled"
            : "Mission clôturée"
          : isEn
            ? "Upon your approval"
            : "Sur votre accord",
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
          ? "Disputed milestone funds remain frozen until a human Tango Operations analyst issues a documented decision."
          : "Les fonds du jalon contesté restent gelés jusqu'à la décision motivée d'un analyste humain Tango Opérations.",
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
              ? `${studioName} published updated Agreement v${seq.currentVersion}. Review the revised scope and confirm acceptance.`
              : `${studioName} a publié la Version v${seq.currentVersion}. Vérifiez le périmètre révisé et confirmez votre accord.`
            : isEn
              ? `Review the scope, milestones, and binary criteria proposed by ${studioName}, then accept v${seq.currentVersion}.`
              : `Vérifiez le périmètre, l'échéancier et les critères proposés par ${studioName}, puis acceptez la v${seq.currentVersion}.`,
        targetId: "section-acceptance",
      };
    }
    if (submittedMilestones.length > 0) {
      const firstSub = submittedMilestones[0]!;
      return {
        badge: isEn ? "Action Needed · Step 3" : "Action attendue · Étape 3",
        tone: "coral" as const,
        text: isEn
          ? `Milestone ${firstSub.orderIndex} ("${firstSub.label}") is ready for review. Approve release or request targeted revisions.`
          : `Le Jalon ${firstSub.orderIndex} (« ${firstSub.label} ») est prêt pour revue. Approuvez la libération ou demandez un ajustement.`,
        targetId: "section-milestones",
      };
    }
    if (hasPendingFunding && bundle.nextFundingRequest) {
      return {
        badge: isEn ? "Action Needed · Step 2" : "Action attendue · Étape 2",
        tone: "navy" as const,
        text: isEn
          ? `Fund the scheduled tranche of ${formatEurCents(bundle.nextFundingRequest.amountCents, locale)} via Card or SEPA below.`
          : `Provisionnez la tranche prévue de ${formatEurCents(bundle.nextFundingRequest.amountCents, locale)} par Carte ou SEPA ci-dessous.`,
        targetId: "section-funding",
      };
    }
    if (isCompleted) {
      return {
        badge: isEn ? "Agreement Completed" : "Mission Clôturée",
        tone: "emerald" as const,
        text: isEn
          ? "All milestones are verified and settled. Download the immutable JSON snapshot anytime."
          : "Tous les jalons sont validés et libérés. Téléchargez l'instantané JSON immuable à tout moment.",
        targetId: "section-audit",
      };
    }
    return {
      badge: isEn ? "Funds Protected · In Progress" : "Fonds Protégés · En cours",
      tone: "navy" as const,
      text: isEn
        ? `No action required right now. ${studioName} is preparing the next deliverable.`
        : `Aucune action requise pour l'instant. ${studioName} prépare le prochain livrable.`,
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
    <div className="min-h-screen flex flex-col bg-[#FFFDF9] text-[#141833]">
      <TestModeWorkspaceBar locale={locale} />

      {/* Glassmorphic High-Trust Bilateral Header */}
      <header className="tango-glass border-b border-[#141833]/10 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <TangoLogo variant="light" size="sm" className="shrink-0" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[11px] uppercase px-2.5 py-0.5 bg-[#FFF6ED] border border-[#EFE7DA] text-[#141833] rounded-full truncate max-w-[220px]">
                  <Building2 className="w-3 h-3 text-[#FF5436] shrink-0" aria-hidden="true" />
                  <span className="truncate">{studioName}</span>
                </span>
                <span className="font-mono tabular-nums text-[11px] uppercase px-2.5 py-0.5 bg-[#141833] text-white rounded-full">
                  v{seq.currentVersion}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] font-mono text-[#5E6687]">
                <span className="inline-flex items-center gap-1 text-emerald-800">
                  <Lock className="w-3 h-3 text-[#10B981]" aria-hidden="true" />
                  {isEn
                    ? "Guest Client Portal · Zero account needed"
                    : "Portail Client Invité · Sans création de compte"}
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
              className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#141833]/15 hover:border-[#141833]/40 text-xs font-mono uppercase rounded-full transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-[#635BFF]" aria-hidden="true" />
              <span>{isEn ? "FR" : "EN"}</span>
            </button>

            <CopyButton
              value={`/s/${token}`}
              resolveOrigin
              locale={locale}
              variant="subtle"
              size="sm"
              label={isEn ? "Copy Link" : "Copier lien"}
              copiedLabel={isEn ? "Copied!" : "Lien copié !"}
            />

            <a
              href={`/api/client/${token}`}
              data-testid="download-agreement-snapshot-btn"
              target="_blank"
              rel="noreferrer"
              className="tango-btn-press inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#141833] hover:bg-[#FF5436] text-white text-xs font-mono uppercase rounded-full transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? "JSON ↗" : "JSON ↗"}</span>
            </a>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-7 space-y-6"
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
          className="tango-bento-card p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[#635BFF] font-semibold">
              {isEn
                ? "4-Step Bilateral Séquestre"
                : "Parcours séquestre en 4 étapes"}
            </span>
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
            className={`rounded-2xl px-4 py-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
              nextActionGuidance.tone === "danger"
                ? "bg-[#FF5436]/10 border-[#FF5436]/40 text-[#141833]"
                : nextActionGuidance.tone === "coral"
                  ? "bg-[#FFF6ED] border-[#FF5436]/35 text-[#141833]"
                  : nextActionGuidance.tone === "emerald"
                    ? "bg-[#10B981]/10 border-[#10B981]/30 text-emerald-950"
                    : "bg-[#635BFF]/[0.06] border-[#635BFF]/20 text-[#141833]"
            }`}
          >
            <div className="space-y-0.5">
              <span className="inline-block font-mono text-[11px] font-semibold uppercase tracking-wider text-[#FF5436]">
                {nextActionGuidance.badge}
              </span>
              <p className="text-xs sm:text-sm leading-relaxed">
                {nextActionGuidance.text}
              </p>
            </div>
            <button
              type="button"
              onClick={() => scrollToSection(nextActionGuidance.targetId)}
              className="tango-btn-press shrink-0 self-start sm:self-center px-3.5 py-1.5 bg-[#141833] hover:bg-[#FF5436] text-white font-mono text-[11px] uppercase tracking-wider rounded-full transition-colors"
            >
              {isEn ? "Go to step ↓" : "Voir l'étape ↓"}
            </button>
          </div>
        </section>

        {/* Agreement Overview, Co-Branded Bilateral Identity & Financial Summary Vault */}
        <section
          id="section-agreement"
          className="tango-bento-card p-6 md:p-8 space-y-6"
        >
          {/* Status & Bilateral Parties */}
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-[#141833]/10 pb-6">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="client-sequestre-status"
                  className="font-mono text-xs uppercase px-3 py-0.5 bg-[#141833] text-white rounded-full font-semibold"
                >
                  {seq.status}
                </span>
                <span
                  data-testid="client-version-badge"
                  className="font-mono tabular-nums text-xs uppercase px-3 py-0.5 border border-[#141833]/20 bg-[#FFF6ED] rounded-full font-semibold"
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
                        ? `Awaiting Acceptance (v${seq.currentVersion})`
                        : `En attente d'acceptation (v${seq.currentVersion})`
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

              <h1 className="font-editorial text-3xl md:text-4xl leading-[1.1] tracking-tight text-[#141833]">
                {seq.title}
              </h1>
              <p className="text-sm text-[#5E6687] leading-relaxed max-w-2xl">
                {seq.description}
              </p>

              {/* Co-Branded Bilateral Counterparty Pill Bar */}
              <div className="pt-1 flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#FFF6ED] border border-[#EFE7DA] rounded-full text-[#141833]">
                  <span className="text-[10px] uppercase text-[#FF5436] font-bold">
                    {isEn ? "Provider" : "Prestataire"}
                  </span>
                  <strong>{studioName}</strong>
                  {freelancer?.siret && (
                    <span className="text-[#5E6687] tabular-nums">
                      · SIRET {freelancer.siret}
                    </span>
                  )}
                </span>
                <span className="text-[#5E6687]" aria-hidden="true">
                  ↔
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#FFF6ED] border border-[#EFE7DA] rounded-full text-[#141833]">
                  <span className="text-[10px] uppercase text-[#635BFF] font-bold">
                    {isEn ? "Client" : "Client"}
                  </span>
                  <strong>{clientOrgName}</strong>
                </span>
              </div>
            </div>

            <div className="text-left md:text-right font-mono tabular-nums space-y-1 shrink-0 bg-[#FFF6ED] border border-[#EFE7DA] p-4 rounded-2xl">
              <div className="text-[11px] uppercase tracking-wider text-[#5E6687]">
                {isEn ? "Total Agreement (HT)" : "Montant Total HT"}
              </div>
              <div className="text-3xl font-bold text-[#141833]">
                {formatEurCents(seq.totalAmountCents, locale)}
              </div>
              <div className="text-xs text-[#FF5436] font-medium">
                {seq.depositBps < 10000
                  ? isEn
                    ? `${(seq.depositBps / 100).toFixed(0)}% Initial Acompte + Top-ups`
                    : `Acompte ${(seq.depositBps / 100).toFixed(0)} % + Compléments`
                  : isEn
                    ? "100% Upfront Funding"
                    : "Provisionnement 100 %"}
              </div>
            </div>
          </div>

          {/* Balanced Financial Summary Bar (Midnight Aurora Vault Card) */}
          <div
            data-testid="client-financial-summary-bar"
            className="tango-aurora-card p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <span className="uppercase tracking-wider text-[#FFB067] font-semibold">
                {isEn
                  ? "Balanced Séquestre Position · Double-Entry"
                  : "Position Financière du Séquestre · Partie Double"}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 text-emerald-300">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                {bundle.balances.isBalanced
                  ? isEn
                    ? "Debits = Credits"
                    : "Débits = Crédits"
                  : isEn
                    ? "Reconciling"
                    : "Rapprochement"}
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
              <div className="space-y-1 border-l-2 border-white/25 pl-3">
                <div className="text-[11px] font-mono uppercase text-[#A5AED0]">
                  {isEn ? "Total Contract" : "Total Contrat"}
                </div>
                <div className="font-mono tabular-nums text-xl font-bold text-white">
                  {formatEurCents(totalContractCents, locale)}
                </div>
                <div className="text-[11px] font-mono text-[#A5AED0]">
                  {bundle.milestones.length}{" "}
                  {isEn ? "milestone(s)" : "jalon(s)"}
                </div>
              </div>

              <div className="space-y-1 border-l-2 border-[#635BFF] pl-3">
                <div className="text-[11px] font-mono uppercase text-[#A5AED0]">
                  {isEn ? "Funded" : "Provisionné"}
                </div>
                <div className="font-mono tabular-nums text-xl font-bold text-white">
                  {formatEurCents(fundedCents, locale)}
                </div>
                <div className="text-[11px] font-mono text-[#A5AED0]">
                  {bundle.fundingProjection}
                </div>
              </div>

              <div className="space-y-1 border-l-2 border-[#10B981] pl-3">
                <div className="text-[11px] font-mono uppercase text-emerald-300">
                  {isEn ? "Released" : "Libéré"}
                </div>
                <div className="font-mono tabular-nums text-xl font-bold text-white">
                  {formatEurCents(releasedCents, locale)}
                </div>
                <div className="text-[11px] font-mono text-[#A5AED0]">
                  {refundedCents > 0
                    ? isEn
                      ? `+ ${formatEurCents(refundedCents, locale)} refunded`
                      : `+ ${formatEurCents(refundedCents, locale)} remboursé`
                    : `${releasedMilestonesCount}/${bundle.milestones.length}`}
                </div>
              </div>

              <div className="space-y-1 border-l-2 border-[#FFB067] pl-3">
                <div className="text-[11px] font-mono uppercase text-[#FFB067]">
                  {isEn ? "Protected Now" : "Protégé actuellement"}
                </div>
                <div className="font-mono tabular-nums text-xl font-bold text-[#FFB067]">
                  {formatEurCents(remainingProtectedCents, locale)}
                </div>
                <div className="text-[11px] font-mono text-[#A5AED0]">
                  {isEn ? "Ring-fenced" : "Cantonné"}
                </div>
              </div>
            </div>

            {/* Proportional Visual Allocation Bar */}
            <div className="space-y-1.5 pt-1">
              <div
                className="h-2.5 w-full bg-white/10 rounded-full overflow-hidden flex"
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
                    className="bg-[#10B981] transition-all duration-300"
                  />
                )}
                {protectedPct > 0 && (
                  <div
                    style={{ width: `${protectedPct}%` }}
                    className="bg-[#FFB067] transition-all duration-300"
                  />
                )}
                {refundedPct > 0 && (
                  <div
                    style={{ width: `${refundedPct}%` }}
                    className="bg-[#FF5436] transition-all duration-300"
                  />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] font-mono text-[#A5AED0]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#10B981]" />
                  {isEn ? "Released" : "Libéré"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#FFB067]" />
                  {isEn ? "Protected" : "Protégé"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-white/25" />
                  {isEn ? "Unfunded" : "Reste à provisionner"}
                </span>
              </div>
            </div>
          </div>

          {/* Three Scannable Counterparty / Fee / Integrity Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="p-4 bg-[#FFF6ED]/70 border border-[#EFE7DA] rounded-2xl space-y-1.5">
              <div className="font-mono uppercase text-[#FF5436] font-semibold">
                {isEn ? "Freelancer Studio" : "Identité du Freelance"}
              </div>
              <div className="font-bold text-sm text-[#141833]">
                {studioName}
              </div>
              <div className="font-mono tabular-nums text-[#5E6687]">
                SIRET : {freelancer?.siret || "—"} · KYC :{" "}
                <strong className="text-[#141833]">
                  {freelancer?.kycStatus}
                </strong>
              </div>
              <div className="text-[#5E6687] leading-snug">
                {freelancer?.address}
              </div>
            </div>

            <div className="p-4 bg-[#FFF6ED]/70 border border-[#EFE7DA] rounded-2xl space-y-1.5">
              <div className="font-mono uppercase text-[#635BFF] font-semibold">
                {isEn ? "Fee & Split" : "Frais Séquestre & Partage"}
              </div>
              <div className="font-mono tabular-nums font-bold text-sm text-[#141833]">
                {formatEurCents(bundle.pricing.estimatedFeeCents, locale)} HT ·{" "}
                {formatEurCents(
                  bundle.pricing.estimatedFeeTtcCents ??
                    Math.round(bundle.pricing.estimatedFeeCents * 1.2),
                  locale
                )}{" "}
                TTC
              </div>
              <div className="font-mono tabular-nums text-[#5E6687]">
                {isEn ? "Client: " : "Client : "}
                {formatEurCents(
                  bundle.pricing.clientFeeShareTtcCents ??
                    bundle.pricing.clientFeeShareCents,
                  locale
                )}{" "}
                · {isEn ? "Freelancer: " : "Freelance : "}
                {formatEurCents(
                  bundle.pricing.freelancerFeeShareTtcCents ??
                    bundle.pricing.freelancerFeeShareCents,
                  locale
                )}
              </div>
              <div className="text-[#5E6687] font-mono text-[11px] leading-relaxed">
                {seq.feeBearer} · 4,9 % HT / {isEn ? "milestone" : "jalon"} (
                <Link
                  href={isEn ? "/en/terms" : "/cgu"}
                  className="underline underline-offset-2 text-[#141833] hover:text-[#FF5436]"
                >
                  {isEn ? "Terms" : "CGU"}
                </Link>
                )
              </div>
            </div>

            <div className="p-4 bg-[#FFF6ED]/70 border border-[#EFE7DA] rounded-2xl space-y-1.5">
              <div className="font-mono uppercase text-emerald-700 font-semibold">
                {isEn ? "SHA-256 Proof" : "Empreinte SHA-256"}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="font-mono tabular-nums text-xs text-[#141833] font-semibold"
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
                    label="Hash"
                    copiedLabel="✓"
                  />
                )}
              </div>
              <p className="text-[#5E6687] leading-snug">
                {isEn
                  ? "Any scope revision creates a new version requiring fresh approval."
                  : "Toute modification génère une nouvelle version soumise à accord."}
              </p>
            </div>
          </div>

          {/* Deliverable Scope & Optional Version History */}
          <div className="p-4 bg-[#FFF6ED]/50 border border-[#EFE7DA] rounded-2xl text-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-mono uppercase text-[#5E6687] font-semibold">
                {isEn
                  ? `Contractual Scope (v${seq.currentVersion})`
                  : `Périmètre contractuel (v${seq.currentVersion})`}
              </div>
              {bundle.versions.length > 1 && (
                <button
                  type="button"
                  onClick={() => setShowVersionHistory((v) => !v)}
                  className="inline-flex items-center gap-1 font-mono text-[11px] uppercase text-[#635BFF] hover:underline"
                >
                  <History className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {showVersionHistory
                      ? isEn
                        ? "Hide versions"
                        : "Masquer versions"
                      : isEn
                        ? `Versions (${bundle.versions.length})`
                        : `Historique (${bundle.versions.length})`}
                  </span>
                </button>
              )}
            </div>
            <p className="text-sm text-[#141833] leading-relaxed">
              {seq.deliverableScope}
            </p>

            {showVersionHistory && bundle.versions.length > 1 && (
              <div className="pt-3 mt-2 border-t border-[#141833]/10 space-y-2">
                {bundle.versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="p-2.5 bg-white border border-[#EFE7DA] rounded-xl flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]"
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
                    <span className="text-[#5E6687] tabular-nums">
                      {ver.contentHash.slice(0, 12)}…
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Concise Collapsible Buyer Protection Card */}
        <section
          data-testid="client-protection-explainer"
          className="tango-bento-card overflow-hidden"
        >
          <button
            type="button"
            aria-expanded={protectionOpen}
            onClick={() => setProtectionOpen((prev) => !prev)}
            className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#FFF6ED]/50 transition-colors"
          >
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-xl bg-[#10B981]/12 border border-[#10B981]/25 text-[#10B981] inline-flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-emerald-700 font-semibold">
                  {isEn ? "Bilateral Protection" : "Garantie Bilatérale"}
                </div>
                <h2 className="font-editorial text-xl text-[#141833]">
                  {isEn
                    ? "How Tango Séquestre protects your funds"
                    : "Comment Tango Séquestre protège vos fonds"}
                </h2>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase text-[#5E6687] shrink-0">
              {protectionOpen ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </span>
          </button>

          {protectionOpen && (
            <div className="px-6 pb-6 pt-3 border-t border-[#141833]/8 grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
              <div className="p-3.5 bg-[#FFF6ED]/70 border border-[#EFE7DA] rounded-2xl space-y-1">
                <div className="font-mono uppercase font-semibold text-[#141833] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#FF5436]" aria-hidden="true" />
                  {isEn ? "1. Ring-Fenced" : "1. Cantonné par jalon"}
                </div>
                <p className="text-[#5E6687] leading-relaxed">
                  {isEn
                    ? "Funds are safeguarded per milestone via an EU-licensed PSP model—never on Tango's balance sheet."
                    : "Fonds affectés jalon par jalon via un modèle PSP européen agréé — jamais sur le bilan Tango."}
                </p>
              </div>

              <div className="p-3.5 bg-[#FFF6ED]/70 border border-[#EFE7DA] rounded-2xl space-y-1">
                <div className="font-mono uppercase font-semibold text-[#141833] flex items-center gap-1.5">
                  <FileCheck2 className="w-3.5 h-3.5 text-[#10B981]" aria-hidden="true" />
                  {isEn ? "2. Your Sign-Off" : "2. Déblocage sur accord"}
                </div>
                <p className="text-[#5E6687] leading-relaxed">
                  {isEn
                    ? "Deliverables and proofs are checked against binary criteria before you approve payout."
                    : "Chaque livrable est déposé avec ses preuves avant votre validation de déblocage."}
                </p>
              </div>

              <div className="p-3.5 bg-[#FFF6ED]/70 border border-[#EFE7DA] rounded-2xl space-y-1">
                <div className="font-mono uppercase font-semibold text-[#141833] flex items-center gap-1.5">
                  <Scale className="w-3.5 h-3.5 text-[#635BFF]" aria-hidden="true" />
                  {isEn ? "3. Human Mediation" : "3. Médiation humaine"}
                </div>
                <p className="text-[#5E6687] leading-relaxed">
                  {isEn
                    ? "Any dispute freezes the milestone immediately for 100% human Operations review."
                    : "Tout litige gèle immédiatement le jalon pour revue 100 % humaine par nos équipes."}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* STEP 1: Explicit Agreement Acceptance */}
        {!currentVersion?.acceptedAt && (
          <section
            id="section-acceptance"
            data-testid="client-acceptance-section"
            className="tango-bento-card border-2 border-[#FF5436] p-6 md:p-8 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="font-mono text-xs uppercase text-[#FF5436] font-semibold">
                  {isEn
                    ? `Step 1 · Accept Version v${seq.currentVersion}`
                    : `Étape 1 · Accepter la Version v${seq.currentVersion}`}
                </span>
                <h2 className="font-editorial text-2xl md:text-3xl mt-1">
                  {isEn
                    ? "Confirm Scope & Milestone Criteria"
                    : "Valider le périmètre et les critères d'acceptation"}
                </h2>
              </div>
              <span className="font-mono tabular-nums text-xs px-3 py-1 bg-[#FFF6ED] border border-[#EFE7DA] rounded-full text-[#5E6687]">
                SHA-256 : {currentVersion?.contentHash.slice(0, 10)}…
              </span>
            </div>

            {seq.currentVersion > 1 && (
              <div className="p-3.5 bg-[#FFB067]/20 border border-[#FF5436]/35 rounded-2xl text-xs font-mono text-[#141833]">
                {isEn
                  ? `Updated terms in v${seq.currentVersion}. Prior acceptance stays archived; please confirm v${seq.currentVersion} to continue.`
                  : `Termes révisés en v${seq.currentVersion}. Votre accord précédent reste archivé ; confirmez la v${seq.currentVersion} pour poursuivre.`}
              </div>
            )}

            <form onSubmit={handleAcceptAgreement} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="client-accept-name"
                    className="block text-xs font-mono uppercase mb-1.5 text-[#141833]"
                  >
                    {isEn ? "Signatory Full Name" : "Nom complet du signataire"}
                  </label>
                  <input
                    id="client-accept-name"
                    type="text"
                    required
                    data-testid="client-accept-name-input"
                    value={acceptedByName}
                    onChange={(e) => setAcceptedByName(e.target.value)}
                    className="w-full px-4 py-2.5 bg-white border border-[#141833]/20 focus:border-[#635BFF] text-sm rounded-xl"
                  />
                </div>
                <div>
                  <label
                    htmlFor="client-accept-email"
                    className="block text-xs font-mono uppercase mb-1.5 text-[#141833]"
                  >
                    {isEn ? "Business Email" : "E-mail professionnel"}
                  </label>
                  <input
                    id="client-accept-email"
                    type="email"
                    required
                    data-testid="client-accept-email-input"
                    value={acceptedByEmail}
                    onChange={(e) => setAcceptedByEmail(e.target.value)}
                    className="w-full px-4 py-2.5 bg-white border border-[#141833]/20 focus:border-[#635BFF] text-sm rounded-xl"
                  />
                </div>
              </div>

              <label className="flex items-start gap-3 p-4 bg-[#FFF6ED]/80 border border-[#EFE7DA] hover:border-[#141833]/35 rounded-2xl cursor-pointer text-xs leading-relaxed transition-colors">
                <input
                  type="checkbox"
                  data-testid="client-accept-checkbox"
                  checked={explicitCheckbox}
                  onChange={(e) => setExplicitCheckbox(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#FF5436] shrink-0"
                />
                <span>
                  {isEn
                    ? `I explicitly accept Agreement Version v${seq.currentVersion} with ${studioName} (${formatEurCents(seq.totalAmountCents, locale)}) and its binary acceptance criteria.`
                    : `J'accepte explicitement la version v${seq.currentVersion} de cet accord avec ${studioName} (${formatEurCents(seq.totalAmountCents, locale)}) et ses critères d'acceptation binaires.`}
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="submit"
                  data-testid="client-accept-submit-btn"
                  disabled={busy}
                  className="tango-btn-coral inline-flex items-center gap-2 px-6 py-3 disabled:opacity-60 font-mono text-xs uppercase tracking-wider rounded-full"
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
                <span className="text-[11px] font-mono text-[#5E6687]">
                  {isEn
                    ? "Timestamped with SHA-256 hash"
                    : "Horodaté avec empreinte SHA-256"}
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
            className="tango-bento-card border-2 border-[#141833] p-6 md:p-8 space-y-6"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#141833]/10">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 font-mono text-xs uppercase text-[#635BFF] font-semibold">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isEn
                      ? "Step 2 · Test Payment Methods (Card & SEPA)"
                      : "Étape 2 · Moyens de paiement de test (Carte & SEPA)"}
                  </span>
                </div>
                <h2 className="font-editorial text-2xl md:text-3xl">
                  {isEn
                    ? bundle.nextFundingRequest.explanationEn
                    : bundle.nextFundingRequest.explanationFr}
                </h2>
              </div>
              <div className="bg-[#FFF6ED] border border-[#EFE7DA] px-4 py-3 rounded-2xl text-left md:text-right shrink-0">
                <div className="text-[10px] font-mono uppercase text-[#5E6687]">
                  {isEn ? "Tranche to Secure" : "Tranche à sécuriser"}
                </div>
                <div className="font-mono tabular-nums text-2xl font-bold text-[#FF5436]">
                  {formatEurCents(bundle.nextFundingRequest.amountCents, locale)}
                </div>
              </div>
            </div>

            {/* Primary Rail: Lemonway Sandbox Hosted PSP (Card WebKit 3DS v2 + Dedicated Virtual IBAN) */}
            {(() => {
              const tranchePrincipal = bundle.nextFundingRequest.amountCents;
              const trancheFeeHt =
                tranchePrincipal > 0
                  ? Math.max(900, Math.round(tranchePrincipal * 0.049))
                  : 0;
              const trancheVat = Math.round(trancheFeeHt * 0.2);
              const clientShareTtcPreview =
                seq.feeBearer === "CLIENT"
                  ? trancheFeeHt + trancheVat
                  : seq.feeBearer === "SPLIT_50_50"
                    ? Math.ceil(trancheFeeHt / 2) + Math.ceil(trancheVat / 2)
                    : 0;
              const grossLwCharge = tranchePrincipal + clientShareTtcPreview;

              return (
                <div
                  data-testid="lemonway-hybrid-funding-panel"
                  className="tango-aurora-card p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-4">
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        {isEn
                          ? "Lemonway Sandbox · ACPR Payment Institution (CIB 16568)"
                          : "Lemonway Sandbox · Établissement de Paiement Agréé ACPR (CIB 16568)"}
                      </span>
                      <h3 className="font-editorial text-xl sm:text-2xl text-white">
                        {isEn
                          ? "Safeguard funds on a segregated Lemonway wallet"
                          : "Cantonner les fonds sur un portefeuille dédié Lemonway"}
                      </h3>
                    </div>
                    <div className="text-left sm:text-right font-mono text-xs bg-white/8 border border-white/15 rounded-xl px-3.5 py-2">
                      <div className="text-[10px] uppercase text-[#A5AED0]">
                        {isEn ? "Total to Safeguard" : "Total à régler (TTC)"}
                      </div>
                      <div
                        className="text-lg font-bold text-white tabular-nums"
                        data-testid="lemonway-gross-charge-preview"
                      >
                        {formatEurCents(grossLwCharge, locale)}
                      </div>
                      {clientShareTtcPreview > 0 && (
                        <div className="text-[10px] text-[#FFB067] tabular-nums">
                          {isEn
                            ? `Incl. ${formatEurCents(clientShareTtcPreview, locale)} client fee share`
                            : `Dont ${formatEurCents(clientShareTtcPreview, locale)} quote-part frais client`}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-2xl bg-white/7 border border-white/15 p-4 flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase font-bold text-white">
                            <CreditCard className="w-4 h-4 text-[#FF5436]" aria-hidden="true" />
                            {isEn
                              ? "Card / CB · WebKit 3DS v2"
                              : "Carte Bancaire / CB · WebKit 3DS v2"}
                          </span>
                          <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200">
                            PSD2 · ≤ 3 000 €
                          </span>
                        </div>
                        <p className="text-xs text-[#A5AED0] leading-relaxed">
                          {grossLwCharge > 300_000
                            ? isEn
                              ? "Card payments are capped at €3,000 per deposit to protect against post-release chargeback risk. Please use the Dedicated Virtual IBAN SEPA transfer opposite."
                              : "Le paiement par carte est plafonné à 3 000 € par versement pour limiter le risque de chargeback. Utilisez le virement SEPA via IBAN virtuel dédié ci-contre."
                            : isEn
                              ? "Redirects to Lemonway WebKit 3D Secure v2 checkout (capped at €3,000). Settlement is verified exclusively via Webhook + Verify-by-Fetch."
                              : "Redirection vers la page hébergée Lemonway WebKit 3D Secure v2 (plafonné à 3 000 €). Règlement validé par Webhook + Verify-by-Fetch."}
                        </p>
                      </div>
                      <div className="space-y-2">
                        <button
                          type="button"
                          data-testid="lemonway-card-webkit-btn"
                          disabled={busy || grossLwCharge > 300_000}
                          onClick={handleLemonwayCardWebKit}
                          className="tango-btn-coral w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-mono uppercase font-semibold rounded-full"
                        >
                          {pendingActionKey === "lemonway:CARD_CB" ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {isEn
                              ? "Pay via Lemonway WebKit 3DS"
                              : "Payer via Lemonway WebKit 3DS"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowLwTestCards((prev) => !prev)}
                          className="w-full text-center font-mono text-[11px] text-[#FFB067] hover:underline"
                        >
                          {showLwTestCards
                            ? isEn
                              ? "Hide Sandbox 3DS test cards ▲"
                              : "Masquer les cartes de test 3DS ▲"
                            : isEn
                              ? "View Sandbox 3DS test cards ▼"
                              : "Cartes de test Sandbox 3DS ▼"}
                        </button>
                        {showLwTestCards && (
                          <div className="rounded-xl bg-black/30 border border-white/10 p-2.5 font-mono text-[11px] text-white/85 space-y-1">
                            <div>✓ 4970 •••• 0000 · Frictionless 3DS (Succès)</div>
                            <div>✓ 5134 •••• 0019 · Challenge OTP 3DS (Succès)</div>
                            <div>✕ 4970 •••• 0002 · Refus authentification 3DS</div>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-white/7 border border-white/15 p-4 flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs uppercase font-bold text-white">
                            <Landmark className="w-4 h-4 text-[#FFB067]" aria-hidden="true" />
                            {isEn
                              ? "Dedicated SEPA Virtual IBAN"
                              : "Virement SEPA · IBAN Virtuel Dédié"}
                          </span>
                          <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded-full bg-white/15 text-white/90">
                            SCT · FR76
                          </span>
                        </div>
                        <p className="text-xs text-[#A5AED0] leading-relaxed">
                          {isEn
                            ? "Generates a dedicated French Virtual IBAN (FR76 CIB 16568) assigned strictly to this séquestre wallet for automatic wire matching."
                            : "Génère un IBAN virtuel français dédié (FR76 CIB 16568) rattaché à ce séquestre pour rapprochement bancaire automatique."}
                        </p>
                      </div>
                      <button
                        type="button"
                        data-testid="lemonway-sepa-iban-btn"
                        disabled={busy}
                        onClick={handleLemonwayVirtualIban}
                        className="tango-btn-press w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-[#FFF6ED] disabled:opacity-60 text-[#141833] text-xs font-mono uppercase font-semibold rounded-full transition-colors"
                      >
                        {pendingActionKey === "lemonway:SEPA_CREDIT_TRANSFER" && (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        )}
                        <span>
                          {isEn
                            ? "Generate Dedicated Virtual IBAN"
                            : "Émettre un IBAN Virtuel Dédié"}
                        </span>
                      </button>
                    </div>
                  </div>

                  {lwVibanState && (
                    <div
                      data-testid="lemonway-viban-instructions-card"
                      className="rounded-2xl bg-white text-[#141833] p-5 space-y-4 shadow-lg"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#141833]/10 pb-3">
                        <div>
                          <p className="font-mono text-[10px] uppercase tracking-wider text-emerald-700 font-bold">
                            {isEn
                              ? "Dedicated Virtual IBAN Ready · Waiting for SEPA Wire"
                              : "IBAN Virtuel Dédié Actif · En attente de virement SEPA"}
                          </p>
                          <p className="font-mono text-xs text-[#5E6687]">
                            Wallet : <strong>{lwVibanState.escrowWalletId}</strong>
                          </p>
                        </div>
                        <CopyButton
                          value={lwVibanState.instructions.iban}
                          locale={locale}
                          variant="subtle"
                          size="sm"
                          label={isEn ? "Copy IBAN" : "Copier l'IBAN"}
                          copiedLabel={isEn ? "IBAN Copied" : "IBAN copié"}
                        />
                      </div>

                      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
                        <div className="p-3 rounded-xl bg-[#FFF6ED] border border-[#EFE7DA]">
                          <dt className="text-[10px] uppercase text-[#5E6687]">IBAN (FR)</dt>
                          <dd
                            className="font-bold text-[#141833] mt-0.5"
                            data-testid="lemonway-viban-number"
                          >
                            {lwVibanState.instructions.iban}
                          </dd>
                        </div>
                        <div className="p-3 rounded-xl bg-[#FFF6ED] border border-[#EFE7DA]">
                          <dt className="text-[10px] uppercase text-[#5E6687]">
                            {isEn ? "BIC / Reconciliation Ref" : "BIC & Référence Virement"}
                          </dt>
                          <dd className="font-bold text-[#141833] mt-0.5">
                            {lwVibanState.instructions.bic} · {lwVibanState.instructions.reference}
                          </dd>
                        </div>
                      </dl>

                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <button
                          type="button"
                          data-testid="lemonway-simulate-wire-arrival-btn"
                          disabled={busy}
                          onClick={handleSimulateLemonwayWireArrival}
                          className="tango-btn-press inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-mono uppercase font-semibold transition-colors"
                        >
                          {pendingActionKey === "lemonway:simulate_wire" && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          )}
                          <span>
                            {isEn
                              ? "Simulate Incoming SEPA Wire (Sandbox Backoffice)"
                              : "Simuler la réception du virement SEPA (Backoffice Sandbox)"}
                          </span>
                        </button>
                        <button
                          type="button"
                          data-testid="lemonway-sync-funding-btn"
                          disabled={busy}
                          onClick={handleSyncLemonwayFunding}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full border border-[#141833]/20 hover:bg-[#141833]/5 text-xs font-mono uppercase text-[#141833]"
                        >
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isEn ? "Verify Status" : "Vérifier statut"}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="pt-2 border-t border-[#141833]/10">
              <p className="font-mono text-[11px] uppercase tracking-wider text-[#5E6687] font-semibold mb-3">
                {isEn
                  ? "Presenter Fast-Forward Mode · Instant Deterministic Scenarios"
                  : "Mode Présentateur · Simulation Instantanée (Fast-Forward)"}
              </p>
            </div>

            {/* Group A: Settlement Success Scenarios */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-5 bg-[#10B981]/[0.06] border border-[#10B981]/30 rounded-2xl flex flex-col justify-between gap-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-emerald-950">
                      <CreditCard className="w-4 h-4 text-[#10B981]" aria-hidden="true" />
                      {isEn ? "Instant Card" : "Carte Instantanée"}
                    </span>
                    <StatusBadge label="3DS · INSTANT" tone="success" />
                  </div>
                  <p className="text-xs text-[#5E6687] leading-snug">
                    {isEn
                      ? "Signed PSP webhook posts balanced FUNDING_CONFIRMED ledger entry immediately."
                      : "Webhook PSP signé avec écriture FUNDING_CONFIRMED immédiate."}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="simulate-card-success-btn"
                  disabled={busy}
                  onClick={() => handleSimulateFunding("CARD_SUCCESS")}
                  className="tango-btn-press w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-mono uppercase font-semibold rounded-full transition-colors shadow-xs"
                >
                  {pendingActionKey === "funding:CARD_SUCCESS" && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  )}
                  <span>
                    {isEn
                      ? "Pay with Test Card (Instant)"
                      : "Régler par Carte de Test"}
                  </span>
                </button>
              </div>

              <div className="p-5 bg-[#635BFF]/[0.05] border border-[#635BFF]/25 rounded-2xl flex flex-col justify-between gap-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase text-[#141833]">
                      <Landmark className="w-4 h-4 text-[#635BFF]" aria-hidden="true" />
                      {isEn ? "SEPA Transfer" : "Virement SEPA"}
                    </span>
                    <StatusBadge label="SEPA · CLEARED" tone="info" />
                  </div>
                  <p className="text-xs text-[#5E6687] leading-snug">
                    {isEn
                      ? "Initiates PENDING SEPA order, then confirms settlement via signed webhook."
                      : "Ordre SEPA PENDING suivi de la confirmation bancaire signée."}
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="simulate-sepa-success-btn"
                  disabled={busy}
                  onClick={() =>
                    handleSimulateFunding("SEPA_PENDING_THEN_SUCCESS")
                  }
                  className="tango-btn-press w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#141833] hover:bg-[#635BFF] disabled:opacity-60 text-white text-xs font-mono uppercase font-semibold rounded-full transition-colors"
                >
                  {pendingActionKey === "funding:SEPA_PENDING_THEN_SUCCESS" && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  )}
                  <span>
                    {isEn
                      ? "Pay with Test SEPA"
                      : "Régler par Virement SEPA"}
                  </span>
                </button>
              </div>
            </div>

            {/* Group B: Pending Webhook, Declined & Expired Resilience Scenarios */}
            <div className="space-y-2.5 pt-3 border-t border-[#141833]/10">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#5E6687] font-semibold">
                {isEn
                  ? "Resilience & Edge-Case Scenarios"
                  : "Scénarios de résilience (attente, refus, expiration)"}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <button
                  type="button"
                  data-testid="simulate-sepa-pending-btn"
                  disabled={busy}
                  onClick={() => handleSimulateFunding("SEPA_PENDING")}
                  className="tango-btn-press p-3.5 text-left bg-[#FFF6ED]/70 hover:bg-[#FFB067]/20 border border-[#EFE7DA] rounded-2xl space-y-1 transition-colors disabled:opacity-60"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] uppercase font-bold text-[#141833]">
                    <span>{isEn ? "Pending SEPA" : "SEPA en attente"}</span>
                    {pendingActionKey === "funding:SEPA_PENDING" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 text-[#5E6687]" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#5E6687] leading-snug">
                    {isEn ? "Stays PENDING (0 € posted)" : "Reste PENDING (0 € posté)"}
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="simulate-card-failure-btn"
                  disabled={busy}
                  onClick={() => handleSimulateFunding("CARD_FAILURE")}
                  className="tango-btn-press p-3.5 text-left bg-white hover:bg-[#FF5436]/10 border border-[#FF5436]/40 rounded-2xl space-y-1 transition-colors disabled:opacity-60"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] uppercase font-bold text-[#FF5436]">
                    <span>{isEn ? "Card Declined" : "Carte refusée"}</span>
                    {pendingActionKey === "funding:CARD_FAILURE" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#5E6687] leading-snug">
                    {isEn ? "3DS decline — retry ready" : "Refus 3DS — reprise propre"}
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="simulate-sepa-failure-btn"
                  disabled={busy}
                  onClick={() => handleSimulateFunding("SEPA_FAILURE")}
                  className="tango-btn-press p-3.5 text-left bg-white hover:bg-[#FF5436]/10 border border-[#FF5436]/30 rounded-2xl space-y-1 transition-colors disabled:opacity-60"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] uppercase font-bold text-[#C83218]">
                    <span>{isEn ? "SEPA Rejected" : "Rejet SEPA"}</span>
                    {pendingActionKey === "funding:SEPA_FAILURE" ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#5E6687] leading-snug">
                    {isEn ? "Zero ledger mutation" : "Aucune écriture comptable"}
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="simulate-expired-session-btn"
                  disabled={busy}
                  onClick={() => handleSimulateFunding("EXPIRED_SESSION")}
                  className="tango-btn-press p-3.5 text-left bg-white hover:bg-[#FFF6ED] border border-[#141833]/20 rounded-2xl space-y-1 transition-colors disabled:opacity-60"
                >
                  <div className="flex items-center justify-between font-mono text-[11px] uppercase font-bold text-[#141833]">
                    <span>{isEn ? "Expired Session" : "Session expirée"}</span>
                    {pendingActionKey === "funding:EXPIRED_SESSION" && (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#5E6687] leading-snug">
                    {isEn ? "Checkout timeout" : "Tranche reste ouverte"}
                  </p>
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Payment History & Webhook Idempotency Replay */}
        {bundle.payments.length > 0 && (
          <section className="tango-bento-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="font-mono text-xs uppercase text-[#635BFF] font-semibold">
                  {isEn ? "Payments & Webhooks" : "Paiements & Webhooks"}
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
                className="tango-btn-press inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#FFF6ED] border border-[#EFE7DA] hover:border-[#141833]/35 text-xs font-mono uppercase rounded-full transition-colors disabled:opacity-60"
              >
                {pendingActionKey === "replay_webhook" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-[#635BFF]" aria-hidden="true" />
                )}
                <span>
                  {isEn ? "Replay Webhook (Idempotency)" : "Rejouer webhook (Idempotence)"}
                </span>
              </button>
            </div>

            <div className="divide-y divide-[#141833]/8 text-xs font-mono">
              {bundle.payments.map((pay) => (
                <div
                  key={pay.id}
                  data-testid={`client-payment-row-${pay.status}`}
                  className="py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong>{pay.method}</strong>
                      <span className="text-[#5E6687]">({pay.scenario})</span>
                      <span>·</span>
                      <span className="tabular-nums font-bold text-[#141833]">
                        {formatEurCents(pay.amountCents, locale)}
                      </span>
                      {pay.failureReason && (
                        <span className="text-[#FF5436]">
                          — {pay.failureReason}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#5E6687] tabular-nums">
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
          className="tango-bento-card p-6 md:p-8 space-y-5"
        >
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <span className="font-mono text-xs uppercase text-[#FF5436] font-semibold">
                {isEn
                  ? "Steps 3 & 4 · Milestones & Client Sign-Off"
                  : "Étapes 3 & 4 · Jalons & Validation Client"}
              </span>
              <h2 className="font-editorial text-2xl md:text-3xl mt-1">
                {isEn
                  ? "Review Evidence & Approve Release"
                  : "Vérifiez les preuves et validez le déblocage"}
              </h2>
            </div>
            <span className="font-mono tabular-nums text-xs text-[#5E6687]">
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
                  className={`p-5 md:p-6 rounded-2xl space-y-4 transition-colors ${
                    isActionable
                      ? "bg-[#FFF6ED] border-2 border-[#FF5436]"
                      : ms.status === "RELEASED"
                        ? "bg-[#10B981]/[0.05] border border-[#10B981]/30"
                        : "bg-[#FFFDF9] border border-[#141833]/12"
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums text-xs font-bold uppercase px-2.5 py-0.5 bg-[#141833] text-white rounded-full">
                          {isEn
                            ? `Milestone ${ms.orderIndex}`
                            : `Jalon ${ms.orderIndex}`}
                        </span>
                        <span
                          data-testid={`client-ms-status-${ms.orderIndex}`}
                          className="font-mono text-xs uppercase px-2.5 py-0.5 border border-[#141833]/20 bg-white rounded-full"
                        >
                          {ms.status}
                        </span>
                        <span className="text-xs font-medium text-[#5E6687]">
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
                      <h3 className="font-semibold text-base sm:text-lg text-[#141833] pt-0.5">
                        {ms.label}
                      </h3>
                      <p className="text-xs text-[#5E6687] leading-relaxed">
                        {ms.description}
                      </p>
                      {(ms.dueRule || ms.dueDate) && (
                        <div className="text-[11px] font-mono text-[#5E6687] pt-0.5">
                          {isEn ? "Schedule:" : "Échéance :"} {ms.dueRule}
                          {ms.dueDate ? ` (${ms.dueDate})` : ""}
                        </div>
                      )}
                    </div>

                    <div className="text-left md:text-right font-mono tabular-nums space-y-1 shrink-0">
                      <div className="text-xl font-bold text-[#141833]">
                        {formatEurCents(ms.amountCents, locale)}
                      </div>
                      <div className="text-[11px] text-[#5E6687]">
                        {isEn ? "Funded:" : "Provisionné :"}{" "}
                        {formatEurCents(ms.fundedCents, locale)} ·{" "}
                        {isEn ? "Released:" : "Libéré :"}{" "}
                        {formatEurCents(ms.releasedCents, locale)}
                      </div>
                      <div className="w-full md:w-44 h-2 bg-[#141833]/10 rounded-full overflow-hidden ml-auto">
                        <div
                          style={{
                            width: `${msReleasedPct > 0 ? msReleasedPct : msFundedPct}%`,
                          }}
                          className={`h-full rounded-full transition-all ${
                            msReleasedPct >= 100
                              ? "bg-[#10B981]"
                              : "bg-[#635BFF]"
                          }`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Acceptance criteria */}
                  <div className="text-xs space-y-1.5 bg-white/90 border border-[#EFE7DA] p-3.5 rounded-xl">
                    <div className="font-mono uppercase text-[11px] text-[#5E6687] font-semibold">
                      {isEn
                        ? "Binary Acceptance Criteria:"
                        : "Critères d'acceptation binaires :"}
                    </div>
                    <ul className="space-y-1">
                      {ms.acceptanceCriteriaJson.map((c, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2 text-[#141833]"
                        >
                          <span className="font-mono text-[#FF5436] font-bold shrink-0">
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
                      className="p-3.5 bg-[#FF5436]/10 border border-[#FF5436]/35 rounded-xl text-xs font-mono"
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
                      className="p-4 sm:p-5 bg-white border border-[#141833]/15 rounded-2xl space-y-3.5 text-xs shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono pb-2 border-b border-[#141833]/10">
                        <strong className="text-[#635BFF] uppercase inline-flex items-center gap-1.5">
                          <FileCheck2 className="w-4 h-4" aria-hidden="true" />
                          {isEn
                            ? `Submitted Deliverable (${msDeliverables.length > 1 ? `#${msDeliverables.length}` : "Latest"})`
                            : `Livrable soumis (${msDeliverables.length > 1 ? `#${msDeliverables.length}` : "Dernier dépôt"})`}
                        </strong>
                        <span className="text-[#5E6687] tabular-nums">
                          {formatDateTimeLocale(
                            latestDeliv.submittedAt,
                            locale
                          )}
                        </span>
                      </div>

                      <p className="text-sm text-[#141833] leading-relaxed">
                        {latestDeliv.message}
                      </p>

                      {latestDeliv.checklistEvidenceJson.length > 0 && (
                        <div className="space-y-1.5">
                          {latestDeliv.checklistEvidenceJson.map((ev, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 bg-[#FFF6ED]/70 border border-[#EFE7DA] rounded-xl font-mono flex items-start gap-2"
                            >
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-[#10B981] shrink-0 mt-0.5"
                                aria-hidden="true"
                              />
                              <div>
                                <strong>{ev.criterion}</strong> —{" "}
                                <span className="text-[#141833]/85">
                                  {ev.evidenceNote}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {latestDeliv.externalLinksJson.length > 0 && (
                        <div className="flex flex-wrap gap-2 font-mono">
                          {latestDeliv.externalLinksJson.map((lnk, idx) => (
                            <a
                              key={idx}
                              href={lnk.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FFF6ED] hover:bg-[#141833] text-[#141833] hover:text-white border border-[#EFE7DA] rounded-full transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5 text-[#FF5436]" aria-hidden="true" />
                              <span>{lnk.label}</span>
                              <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                            </a>
                          ))}
                        </div>
                      )}

                      {latestDeliv.filesJson && latestDeliv.filesJson.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono text-[#5E6687]">
                          <span>
                            {isEn ? "Attached:" : "Pièces jointes :"}
                          </span>
                          {latestDeliv.filesJson.map((file, idx) => (
                            <span
                              key={idx}
                              className="px-2.5 py-0.5 bg-[#FFF6ED] border border-[#EFE7DA] rounded-full text-[#141833]"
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
                      className="p-4 sm:p-5 bg-white border-2 border-[#141833] rounded-2xl space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="font-mono text-xs font-bold uppercase text-emerald-800">
                            {isEn
                              ? "Ready for your sign-off"
                              : "Prêt pour votre décision"}
                          </div>
                          <p className="text-xs text-[#5E6687]">
                            {isEn
                              ? `Releases ${formatEurCents(ms.fundedCents || ms.amountCents, locale)} to ${studioName}.`
                              : `Débloque ${formatEurCents(ms.fundedCents || ms.amountCents, locale)} vers ${studioName}.`}
                          </p>
                        </div>

                        <button
                          type="button"
                          data-testid={`approve-milestone-btn-${ms.orderIndex}`}
                          disabled={busy}
                          onClick={() =>
                            handleApproveMilestone(ms.id, ms.orderIndex)
                          }
                          className="tango-btn-press shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white text-xs font-mono uppercase font-semibold rounded-full transition-colors shadow-xs"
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
                              : `Approuver Jalon ${ms.orderIndex} & Libérer →`}
                          </span>
                        </button>
                      </div>

                      <div className="pt-3.5 border-t border-[#141833]/10 space-y-2">
                        <label
                          htmlFor={`change-reason-${ms.orderIndex}`}
                          className="block text-xs font-mono uppercase text-[#141833]"
                        >
                          {isEn
                            ? "Or Request Targeted Revisions"
                            : "Ou demander un ajustement ciblé"}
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
                                ? "Which criterion needs adjustment?"
                                : "Quel critère nécessite un ajustement ?"
                            }
                            className="flex-1 px-4 py-2 border border-[#141833]/20 focus:border-[#635BFF] text-xs rounded-full"
                          />
                          <button
                            type="button"
                            data-testid={`request-changes-btn-${ms.orderIndex}`}
                            disabled={busy}
                            onClick={() =>
                              handleRequestChanges(ms.id, ms.orderIndex)
                            }
                            className="tango-btn-press inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-[#FF5436] text-[#FF5436] hover:bg-[#FF5436] hover:text-white disabled:opacity-60 text-xs font-mono uppercase rounded-full transition-colors"
                          >
                            {pendingActionKey === `changes:${ms.id}` && (
                              <Loader2
                                className="w-3.5 h-3.5 animate-spin"
                                aria-hidden="true"
                              />
                            )}
                            <span>
                              {isEn ? "Request Changes" : "Demander révision"}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-1 text-[11px] font-mono text-[#5E6687]">
                        <span>
                          {isEn
                            ? "Funds stay safeguarded during revisions."
                            : "Les fonds restent protégés pendant la révision."}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setDisputeMilestoneId(ms.id);
                            scrollToSection("section-dispute");
                          }}
                          className="text-[#5E6687] hover:text-[#FF5436] underline"
                        >
                          {isEn ? "Open mediation ↓" : "Ouvrir une médiation ↓"}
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
          className="tango-bento-card p-6 md:p-8 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="font-mono text-xs uppercase text-[#FF5436] font-semibold">
                {isEn
                  ? "Human Mediation & Freeze"
                  : "Médiation Humaine & Gel Conservatoire"}
              </span>
              <h2 className="font-editorial text-2xl mt-1">
                {isEn
                  ? "Open a Dispute for Human Review"
                  : "Ouvrir un litige auprès de l'équipe Opérations"}
              </h2>
            </div>
            <StatusBadge
              label={isEn ? "100% Human Review" : "100 % Revue Humaine"}
              tone="info"
            />
          </div>

          {bundle.disputes.length > 0 && (
            <div className="space-y-2.5">
              {bundle.disputes.map((d) => (
                <div
                  key={d.id}
                  className="p-4 bg-[#FFF6ED] border border-[#FF5436]/35 rounded-2xl space-y-1.5 text-xs font-mono"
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
                  <div className="text-[#141833] font-sans">{d.reason}</div>
                  {d.resolutionExplanation && (
                    <div className="p-2.5 bg-white border border-[#10B981]/35 text-emerald-950 rounded-xl">
                      <strong>
                        {isEn ? "Operations Decision:" : "Décision Opérations :"}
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
                  className="w-full px-4 py-2.5 border border-[#141833]/20 text-xs bg-white rounded-xl"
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
                  {isEn ? "Evidence Note" : "Pièce / Note de preuve"}
                </label>
                <input
                  id="client-dispute-ev"
                  type="text"
                  data-testid="client-dispute-evidence-input"
                  value={disputeEvidenceNote}
                  onChange={(e) => setDisputeEvidenceNote(e.target.value)}
                  className="w-full px-4 py-2.5 border border-[#141833]/20 text-xs rounded-xl"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="client-dispute-reason"
                className="block text-xs font-mono uppercase mb-1.5"
              >
                {isEn
                  ? "Factual Dispute Description"
                  : "Motif factuel du litige"}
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
                    ? "Describe the discrepancy with the signed criteria..."
                    : "Décrivez l'écart constaté par rapport aux critères signés..."
                }
                className="w-full px-4 py-2.5 border border-[#141833]/20 text-xs rounded-xl"
              />
            </div>

            <button
              type="submit"
              data-testid="client-open-dispute-btn"
              disabled={busy}
              className="tango-btn-press inline-flex items-center gap-2 px-5 py-2.5 border border-[#FF5436] text-[#FF5436] hover:bg-[#FF5436] hover:text-white disabled:opacity-60 text-xs font-mono uppercase rounded-full transition-colors"
            >
              {pendingActionKey === "open_dispute" && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>
                {isEn
                  ? "Open Dispute & Freeze Funds"
                  : "Ouvrir un litige & geler le jalon"}
              </span>
            </button>
          </form>
        </section>

        {/* Event Summary & Immutable Audit Trail */}
        <section
          id="section-audit"
          className="tango-bento-card p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-xs uppercase text-[#635BFF] font-semibold">
                {isEn ? "Immutable Event History" : "Journal d'Audit Immuable"}
              </span>
              <h3 className="font-editorial text-xl">
                {isEn
                  ? `Chronological Activity (${bundle.auditLogs.length})`
                  : `Activité chronologique (${bundle.auditLogs.length})`}
              </h3>
            </div>
          </div>

          <div className="divide-y divide-[#141833]/8 text-xs font-mono max-h-72 overflow-y-auto pr-1">
            {bundle.auditLogs.map((log) => (
              <div
                key={log.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <span className="px-2 py-0.5 text-[10px] uppercase bg-[#FFF6ED] border border-[#EFE7DA] rounded-full text-[#141833] shrink-0 font-semibold">
                    {log.actorRole}
                  </span>
                  <span className="text-[#141833] leading-relaxed">
                    {isEn ? log.summaryEn : log.summaryFr}
                  </span>
                </div>
                <div className="text-[#5E6687] tabular-nums text-[11px] shrink-0">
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
