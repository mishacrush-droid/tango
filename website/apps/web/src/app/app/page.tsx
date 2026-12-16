import React from "react";
import Link from "next/link";
import { desc, eq, inArray, or } from "drizzle-orm";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileCheck2,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import {
  auditLogs,
  clientAccessTokens,
  clients,
  deriveDeterministicDemoClientToken,
  disputes,
  milestones,
  sequestres,
} from "@tango/db";
import {
  deriveFundingProjection,
  deriveSequestreDisputedBadge,
} from "@tango/domain";
import { formatDateTimeLocale, formatEurCents, StatusBadge } from "@tango/ui";
import { getInitializedService, requireFreelancerUser } from "@/lib/server";
import { AppShell } from "@/components/AppShell";
import { CopyButton } from "@/components/ui";

interface PriorityCallout {
  id: string;
  tone: "coral" | "warning" | "info" | "danger";
  eyebrow: string;
  title: string;
  detail: string;
  href: string;
  ctaLabel: string;
}

export default async function FreelancerDashboardPage() {
  const user = await requireFreelancerUser();
  const isFr = user.locale !== "en";
  const service = await getInitializedService();

  const balances = await service.getFreelancerDashboardBalances(user.id);

  const userSequestres = await service.db
    .select()
    .from(sequestres)
    .where(eq(sequestres.freelancerId, user.id))
    .orderBy(desc(sequestres.updatedAt));

  const userClients = await service.db
    .select()
    .from(clients)
    .where(eq(clients.freelancerId, user.id));

  const clientMap = new Map(userClients.map((c) => [c.id, c]));
  const sequestreIds = userSequestres.map((s) => s.id);
  const isTestWorkspace = Boolean(user.isSandbox || user.isDemoPersona);
  const activeTokens =
    isTestWorkspace && sequestreIds.length > 0
      ? await service.db
          .select()
          .from(clientAccessTokens)
          .where(inArray(clientAccessTokens.sequestreId, sequestreIds))
      : [];
  const nowMs = Date.now();
  const validTokenHashes = new Set(
    activeTokens
      .filter((t) => !t.revokedAt && new Date(t.expiresAt).getTime() > nowMs)
      .map((t) => t.tokenHash)
  );

  const enrichedSequestres = await Promise.all(
    userSequestres.map(async (s) => {
      const ms = await service.db
        .select()
        .from(milestones)
        .where(eq(milestones.sequestreId, s.id));
      const ds = await service.db
        .select()
        .from(disputes)
        .where(eq(disputes.sequestreId, s.id));
      const sortedMs = [...ms].sort((a, b) => a.orderIndex - b.orderIndex);
      const fundedOrReleasedCount = sortedMs.filter(
        (m) => m.fundedCents >= m.amountCents || m.status === "RELEASED"
      ).length;
      const releasedCount = sortedMs.filter((m) => m.status === "RELEASED").length;
      const openDisputeCount = ds.filter((d) => d.status !== "RESOLVED").length;

      let validDemoClientToken: string | null = null;
      if (isTestWorkspace && s.status !== "DRAFT") {
        const candidate = deriveDeterministicDemoClientToken(s.id);
        if (validTokenHashes.has(candidate.tokenHash)) {
          validDemoClientToken = candidate.rawToken;
        }
      }

      return {
        sequestre: s,
        milestones: sortedMs,
        disputes: ds,
        openDisputeCount,
        fundedOrReleasedCount,
        releasedCount,
        client: clientMap.get(s.clientId),
        fundingProjection: deriveFundingProjection(s.totalAmountCents, sortedMs),
        isDisputed: deriveSequestreDisputedBadge(ds),
        demoClientToken: validDemoClientToken,
      };
    })
  );

  // Strictly scope audit trail to this freelancer's own user actions & séquestre agreements
  const recentAudits =
    sequestreIds.length > 0
      ? await service.db
          .select()
          .from(auditLogs)
          .where(
            or(
              eq(auditLogs.actorId, user.id),
              inArray(auditLogs.sequestreId, sequestreIds)
            )
          )
          .orderBy(desc(auditLogs.createdAt))
          .limit(8)
      : await service.db
          .select()
          .from(auditLogs)
          .where(eq(auditLogs.actorId, user.id))
          .orderBy(desc(auditLogs.createdAt))
          .limit(8);

  // Derived operational metrics across milestones & disputes
  let inClientReviewCents = 0;
  let inClientReviewCount = 0;
  let readyToDeliverCount = 0;
  let openDisputesTotal = 0;
  let totalActiveContractValueCents = 0;

  for (const item of enrichedSequestres) {
    openDisputesTotal += item.openDisputeCount;
    if (
      item.sequestre.status !== "CANCELLED" &&
      item.sequestre.status !== "REFUNDED"
    ) {
      totalActiveContractValueCents += item.sequestre.totalAmountCents;
    }
    for (const m of item.milestones) {
      if (m.status === "SUBMITTED") {
        inClientReviewCents += Math.max(0, m.fundedCents - m.releasedCents);
        inClientReviewCount += 1;
      }
      if (
        (m.status === "FUNDED" || m.status === "CHANGES_REQUESTED") &&
        !item.isDisputed
      ) {
        readyToDeliverCount += 1;
      }
    }
  }

  const pendingActionOrReleasableCents = Math.max(
    balances.releasablePrincipalCents,
    inClientReviewCents
  );

  // Proportional Capital Allocation Bar math
  const securedNetOfReleasable = Math.max(
    0,
    balances.securedPrincipalCents - balances.releasablePrincipalCents
  );
  const allocationTotal = Math.max(
    1,
    securedNetOfReleasable +
      balances.releasablePrincipalCents +
      balances.releasedPrincipalCents +
      balances.refundedPrincipalCents
  );
  const hasAnyLedgerVolume =
    balances.securedPrincipalCents +
      balances.releasedPrincipalCents +
      balances.refundedPrincipalCents >
    0;

  const pctSecured = hasAnyLedgerVolume
    ? Math.round((securedNetOfReleasable / allocationTotal) * 100)
    : 0;
  const pctReleasable = hasAnyLedgerVolume
    ? Math.round((balances.releasablePrincipalCents / allocationTotal) * 100)
    : 0;
  const pctReleased = hasAnyLedgerVolume
    ? Math.round((balances.releasedPrincipalCents / allocationTotal) * 100)
    : 0;
  const pctRefunded = hasAnyLedgerVolume
    ? Math.max(0, 100 - pctSecured - pctReleasable - pctReleased)
    : 0;

  // Compute smart "Actions prioritaires / Next steps" callouts
  const priorityCallouts: PriorityCallout[] = [];

  if (user.kycStatus !== "VERIFIED" || !user.businessName || !user.siret) {
    priorityCallouts.push({
      id: "kyc-onboarding",
      tone: "warning",
      eyebrow: isFr ? "Profil & Conformité KYC" : "Profile & KYC Readiness",
      title: isFr
        ? "Compléter votre identité professionnelle et statut KYC simulé"
        : "Complete your business identity and simulated KYC status",
      detail: isFr
        ? `Statut actuel : ${user.kycStatus}. Requis pour figurer proprement sur les accords versionnés.`
        : `Current status: ${user.kycStatus}. Needed for clean versioned agreement snapshots.`,
      href: "/app/onboarding",
      ctaLabel: isFr ? "Vérifier mon profil →" : "Complete profile →",
    });
  }

  for (const item of enrichedSequestres) {
    if (priorityCallouts.length >= 4) break;

    if (item.isDisputed) {
      priorityCallouts.push({
        id: `dispute-${item.sequestre.id}`,
        tone: "danger",
        eyebrow: isFr ? "Médiation Humaine en Cours" : "Human Mediation Active",
        title: item.sequestre.title,
        detail: isFr
          ? `${item.openDisputeCount} litige ouvert auprès de l'équipe Opérations (/ops). Les fonds non résolus demeurent gelés.`
          : `${item.openDisputeCount} open dispute with Operations (/ops). Unresolved funds remain frozen.`,
        href: `/app/sequestres/${item.sequestre.id}`,
        ctaLabel: isFr ? "Consulter le dossier →" : "Inspect dispute →",
      });
      continue;
    }

    const revisionMs = item.milestones.find(
      (m) => m.status === "CHANGES_REQUESTED"
    );
    if (revisionMs) {
      priorityCallouts.push({
        id: `rev-${revisionMs.id}`,
        tone: "warning",
        eyebrow: isFr
          ? `Modifications demandées · Jalon ${revisionMs.orderIndex}`
          : `Revision requested · Milestone ${revisionMs.orderIndex}`,
        title: `${item.sequestre.title} — ${revisionMs.label}`,
        detail:
          revisionMs.lastChangeRequestReason ||
          (isFr
            ? "Le client a demandé un ajustement sur les critères binaires avant déblocage."
            : "Client requested an adjustment against binary acceptance criteria."),
        href: `/app/sequestres/${item.sequestre.id}`,
        ctaLabel: isFr ? "Soumettre la V2 du livrable →" : "Resubmit deliverable →",
      });
      continue;
    }

    const fundedReadyMs = item.milestones.find((m) => m.status === "FUNDED");
    if (fundedReadyMs) {
      priorityCallouts.push({
        id: `deliver-${fundedReadyMs.id}`,
        tone: "coral",
        eyebrow: isFr
          ? `Fonds sécurisés · Prêt à livrer (Jalon ${fundedReadyMs.orderIndex})`
          : `Funds secured · Ready to deliver (Milestone ${fundedReadyMs.orderIndex})`,
        title: `${item.sequestre.title} — ${formatEurCents(fundedReadyMs.amountCents, user.locale)}`,
        detail: isFr
          ? `Le principal du Jalon ${fundedReadyMs.orderIndex} est provisionné à 100 %. Soumettez votre livrable et la checklist.`
          : `Milestone ${fundedReadyMs.orderIndex} principal is 100% funded. Submit your deliverable packet.`,
        href: `/app/sequestres/${item.sequestre.id}`,
        ctaLabel: isFr ? "Soumettre le livrable →" : "Submit deliverable →",
      });
      continue;
    }

    const submittedMs = item.milestones.find((m) => m.status === "SUBMITTED");
    if (submittedMs) {
      priorityCallouts.push({
        id: `submitted-${submittedMs.id}`,
        tone: "info",
        eyebrow: isFr
          ? `En revue client · Jalon ${submittedMs.orderIndex}`
          : `Awaiting client review · Milestone ${submittedMs.orderIndex}`,
        title: `${item.sequestre.title} (${item.client?.companyName ?? "Client"})`,
        detail: isFr
          ? `${formatEurCents(submittedMs.amountCents, user.locale)} en attente d'approbation client pour libération.`
          : `${formatEurCents(submittedMs.amountCents, user.locale)} awaiting client sign-off to release funds.`,
        href: `/app/sequestres/${item.sequestre.id}`,
        ctaLabel: isFr ? "Suivre ou relancer →" : "Track or remind →",
      });
      continue;
    }

    if (
      item.sequestre.status === "DRAFT" ||
      item.sequestre.status === "AWAITING_ACCEPTANCE"
    ) {
      priorityCallouts.push({
        id: `invite-${item.sequestre.id}`,
        tone: item.sequestre.status === "DRAFT" ? "coral" : "info",
        eyebrow:
          item.sequestre.status === "DRAFT"
            ? isFr
              ? "Brouillon prêt à envoyer"
              : "Draft ready to share"
            : isFr
              ? "En attente d'acceptation & acompte client"
              : "Awaiting client acceptance & deposit",
        title: `${item.sequestre.title} (${item.client?.companyName ?? "Client"})`,
        detail: isFr
          ? `Accord v${item.sequestre.currentVersion} · ${formatEurCents(item.sequestre.totalAmountCents, user.locale)}. Partagez le lien invité sécurisé sans création de compte.`
          : `Agreement v${item.sequestre.currentVersion} · ${formatEurCents(item.sequestre.totalAmountCents, user.locale)}. Share the zero-account guest link.`,
        href: `/app/sequestres/${item.sequestre.id}`,
        ctaLabel:
          item.sequestre.status === "DRAFT"
            ? isFr
              ? "Générer le lien client →"
              : "Generate client link →"
            : isFr
              ? "Ouvrir & copier le lien →"
              : "Open & copy link →",
      });
    }
  }

  return (
    <AppShell user={user}>
      <div className="space-y-8">
        {/* Executive Header & Quick Actions */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2440]/15 pb-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
                {isFr
                  ? "Poste de Pilotage Freelance · Grand Livre Partie Double"
                  : "Freelancer Command Center · Double-Entry Ledger"}
              </span>
              <StatusBadge
                label={`KYC ${user.kycStatus}`}
                tone={user.kycStatus === "VERIFIED" ? "success" : "warning"}
              />
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl text-[#1F2440] tracking-tight">
              {isFr ? `Bonjour, ${user.displayName}` : `Welcome back, ${user.displayName}`}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7290]">
              {user.businessName ? (
                <>
                  <strong className="font-medium text-[#1F2440]">
                    {user.businessName}
                  </strong>
                  {user.siret ? ` · SIRET ${user.siret}` : ""} ·{" "}
                </>
              ) : null}
              {isFr
                ? `${enrichedSequestres.length} dossier(s) séquestre · Volume contractuel actif : `
                : `${enrichedSequestres.length} séquestre agreement(s) · Active contract volume: `}
              <span className="font-mono tabular-nums font-semibold text-[#1F2440]">
                {formatEurCents(totalActiveContractValueCents, user.locale)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/app/clients"
              className="tango-btn-press inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider bg-white border border-[#1F2440]/25 hover:border-[#1F2440] text-[#1F2440] rounded-sm transition-colors"
            >
              <Users className="w-3.5 h-3.5 text-[#6B7290]" aria-hidden="true" />
              <span>
                {isFr
                  ? `Gérer les clients (${userClients.length})`
                  : `Clients (${userClients.length})`}
              </span>
            </Link>
            <Link
              href="/app/sequestres/new"
              data-testid="dashboard-new-sequestre"
              className="tango-btn-press inline-flex items-center gap-2 px-5 py-2.5 bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] text-sm font-medium rounded-sm shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{isFr ? "+ Créer un séquestre" : "+ New séquestre"}</span>
            </Link>
          </div>
        </div>

        {/* 4 Executive KPI Cards + Proportional Allocation Strip */}
        <section aria-label="Synthèse du grand livre" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Total Protected in Séquestre */}
            <div className="bg-[#1F2440] text-[#FAF6F0] p-5 rounded-sm border border-[#1F2440] shadow-sm flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#F2B880]">
                  {isFr ? "Principal sécurisé (Actuel)" : "Protected in Séquestre"}
                </span>
                <ShieldCheck
                  className="w-4 h-4 text-[#F2B880] shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div>
                <div
                  data-testid="dashboard-secured-principal"
                  className="font-mono tabular-nums text-2xl sm:text-[26px] font-bold tracking-tight"
                >
                  {formatEurCents(balances.securedPrincipalCents, user.locale)}
                </div>
                <div className="font-mono tabular-nums text-[11px] text-[#F2B880]/90 mt-1">
                  {readyToDeliverCount > 0
                    ? isFr
                      ? `${readyToDeliverCount} jalon(s) financé(s) prêt(s) à livrer`
                      : `${readyToDeliverCount} funded milestone(s) ready to deliver`
                    : isFr
                      ? "Cantonné sur grand livre miroir"
                      : "Ring-fenced on mirror ledger"}
                </div>
              </div>
              <p className="text-[11px] text-[#A8ADC4] leading-relaxed border-t border-[#6B7290]/30 pt-2.5">
                {isFr
                  ? "Principal provisionné auprès du PSP simulé, non encore libéré ni remboursé."
                  : "Principal funded via simulated PSP and not yet released or refunded."}
              </p>
            </div>

            {/* 2. Pending Client Action / Releasable */}
            <div className="bg-white border border-[#1F2440]/20 p-5 rounded-sm shadow-sm flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#6B7290]">
                  {isFr
                    ? "Principal libérable & En revue"
                    : "Releasable & In Review"}
                </span>
                <Clock
                  className="w-4 h-4 text-[#E85D3D] shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div>
                <div
                  data-testid="dashboard-releasable-principal"
                  className="font-mono tabular-nums text-2xl sm:text-[26px] font-bold text-[#1F2440] tracking-tight"
                >
                  {formatEurCents(balances.releasablePrincipalCents, user.locale)}
                </div>
                <div className="font-mono tabular-nums text-[11px] text-[#6B7290] mt-1">
                  {inClientReviewCount > 0
                    ? isFr
                      ? `${inClientReviewCount} livrable(s) en revue (${formatEurCents(pendingActionOrReleasableCents, user.locale)})`
                      : `${inClientReviewCount} deliverable(s) in client review (${formatEurCents(pendingActionOrReleasableCents, user.locale)})`
                    : isFr
                      ? "Aucun livrable en attente de signature"
                      : "No deliverable awaiting sign-off"}
                </div>
              </div>
              <p className="text-[11px] text-[#6B7290] leading-relaxed border-t border-[#1F2440]/10 pt-2.5">
                {isFr
                  ? "Jalons approuvés en attente de confirmation PSP ou soumis à la validation client."
                  : "Approved milestones awaiting PSP release settlement or client review."}
              </p>
            </div>

            {/* 3. Released Funds (Cumulative) */}
            <div className="bg-white border border-[#1F2440]/20 p-5 rounded-sm shadow-sm flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-800">
                  {isFr ? "Principal libéré (Cumulé)" : "Released Funds (Total)"}
                </span>
                <CheckCircle2
                  className="w-4 h-4 text-emerald-700 shrink-0"
                  aria-hidden="true"
                />
              </div>
              <div>
                <div
                  data-testid="dashboard-released-principal"
                  className="font-mono tabular-nums text-2xl sm:text-[26px] font-bold text-emerald-900 tracking-tight"
                >
                  {formatEurCents(balances.releasedPrincipalCents, user.locale)}
                </div>
                <div className="font-mono tabular-nums text-[11px] text-emerald-800 mt-1">
                  {isFr
                    ? "Écritures comptables équilibrées au centime près"
                    : "Balanced double-entry postings to the exact cent"}
                </div>
              </div>
              <p className="text-[11px] text-[#6B7290] leading-relaxed border-t border-[#1F2440]/10 pt-2.5">
                {isFr
                  ? "Total cumulé des libérations confirmées (indicateur historique, non un solde cantonné)."
                  : "Cumulative settled milestone releases (historical volume, not held balance)."}
              </p>
            </div>

            {/* 4. Refunded & Open Disputes */}
            <div className="bg-white border border-[#1F2440]/20 p-5 rounded-sm shadow-sm flex flex-col justify-between space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#6B7290]">
                  {isFr
                    ? "Remboursé & Litiges"
                    : "Refunded & Open Disputes"}
                </span>
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${
                    openDisputesTotal > 0 ? "text-[#E85D3D]" : "text-[#6B7290]"
                  }`}
                  aria-hidden="true"
                />
              </div>
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <div
                    data-testid="dashboard-refunded-principal"
                    className="font-mono tabular-nums text-2xl sm:text-[26px] font-bold text-[#1F2440] tracking-tight"
                  >
                    {formatEurCents(balances.refundedPrincipalCents, user.locale)}
                  </div>
                  <StatusBadge
                    label={
                      openDisputesTotal > 0
                        ? isFr
                          ? `${openDisputesTotal} LITIGE(S)`
                          : `${openDisputesTotal} DISPUTE(S)`
                        : isFr
                          ? "0 LITIGE"
                          : "0 DISPUTES"
                    }
                    tone={openDisputesTotal > 0 ? "danger" : "success"}
                  />
                </div>
                <div className="font-mono tabular-nums text-[11px] text-[#6B7290] mt-1">
                  {openDisputesTotal > 0
                    ? isFr
                      ? "Revue humaine Opérations (/ops) requise"
                      : "Human Operations (/ops) review active"
                    : isFr
                      ? "Aucun litige ouvert sur vos dossiers"
                      : "Zero active disputes across agreements"}
                </div>
              </div>
              <p className="text-[11px] text-[#6B7290] leading-relaxed border-t border-[#1F2440]/10 pt-2.5">
                {isFr
                  ? "Total cumulé des remboursements client confirmés et suivi des litiges actifs."
                  : "Cumulative settled client refunds and active human-reviewed disputes."}
              </p>
            </div>
          </div>

          {/* Visual Proportional Capital Allocation Bar */}
          <div className="bg-white border border-[#1F2440]/15 px-5 py-4 rounded-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="uppercase tracking-wider text-[#1F2440] font-semibold">
                {isFr
                  ? "Répartition des flux confirmés au grand livre"
                  : "Confirmed Ledger Capital Allocation"}
              </span>
              <span className="tabular-nums text-[#6B7290]">
                {balances.isBalanced
                  ? isFr
                    ? "✓ Grand livre équilibré (Débits = Crédits)"
                    : "✓ Balanced double-entry ledger (Debits = Credits)"
                  : isFr
                    ? "Vérification comptable requise"
                    : "Accounting check required"}
              </span>
            </div>

            <div
              className="h-2.5 w-full rounded-full bg-[#FAF6F0] border border-[#1F2440]/15 overflow-hidden flex"
              role="img"
              aria-label={
                isFr
                  ? "Répartition visuelle des montants sécurisés, libérables, libérés et remboursés"
                  : "Visual breakdown of secured, releasable, released, and refunded amounts"
              }
            >
              {hasAnyLedgerVolume ? (
                <>
                  {pctSecured > 0 && (
                    <div
                      style={{ width: `${pctSecured}%` }}
                      className="bg-[#1F2440] h-full transition-all"
                      title={`Sécurisé: ${pctSecured}%`}
                    />
                  )}
                  {pctReleasable > 0 && (
                    <div
                      style={{ width: `${pctReleasable}%` }}
                      className="bg-[#F2B880] h-full transition-all"
                      title={`Libérable: ${pctReleasable}%`}
                    />
                  )}
                  {pctReleased > 0 && (
                    <div
                      style={{ width: `${pctReleased}%` }}
                      className="bg-emerald-600 h-full transition-all"
                      title={`Libéré: ${pctReleased}%`}
                    />
                  )}
                  {pctRefunded > 0 && (
                    <div
                      style={{ width: `${pctRefunded}%` }}
                      className="bg-[#E85D3D] h-full transition-all"
                      title={`Remboursé: ${pctRefunded}%`}
                    />
                  )}
                </>
              ) : (
                <div className="w-full h-full bg-[#E0D7C9]/50" />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] font-mono tabular-nums text-[#6B7290]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#1F2440]" />
                {isFr ? "Sécurisé" : "Secured"} ({pctSecured} %)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#F2B880]" />
                {isFr ? "Libérable" : "Releasable"} ({pctReleasable} %)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />
                {isFr ? "Libéré" : "Released"} ({pctReleased} %)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#E85D3D]" />
                {isFr ? "Remboursé" : "Refunded"} ({pctRefunded} %)
              </span>
            </div>
          </div>
        </section>

        {/* Smart Priority Actions / Next Steps */}
        {priorityCallouts.length > 0 && (
          <section
            aria-label={isFr ? "Actions prioritaires" : "Priority actions"}
            className="space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles
                  className="w-4 h-4 text-[#E85D3D]"
                  aria-hidden="true"
                />
                <h2 className="font-editorial text-2xl text-[#1F2440]">
                  {isFr
                    ? `Actions prioritaires (${priorityCallouts.length})`
                    : `Next steps & priority actions (${priorityCallouts.length})`}
                </h2>
              </div>
              <span className="text-xs font-mono text-[#6B7290] hidden sm:inline">
                {isFr
                  ? "Calculé en temps réel depuis l'état de vos jalons"
                  : "Computed live from milestone states"}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {priorityCallouts.map((callout) => {
                const borderAccent =
                  callout.tone === "danger"
                    ? "border-l-4 border-l-[#E85D3D] bg-[#E85D3D]/[0.04]"
                    : callout.tone === "coral"
                      ? "border-l-4 border-l-[#E85D3D] bg-white"
                      : callout.tone === "warning"
                        ? "border-l-4 border-l-[#F2B880] bg-white"
                        : "border-l-4 border-l-[#1F2440] bg-white";

                return (
                  <div
                    key={callout.id}
                    className={`border border-[#1F2440]/20 rounded-sm p-4 flex flex-col justify-between gap-3 shadow-sm ${borderAccent}`}
                  >
                    <div className="space-y-1">
                      <div className="font-mono text-[11px] uppercase tracking-wider text-[#E85D3D] font-semibold">
                        {callout.eyebrow}
                      </div>
                      <h3 className="font-medium text-sm text-[#1F2440] font-sans">
                        {callout.title}
                      </h3>
                      <p className="text-xs text-[#6B7290] leading-relaxed">
                        {callout.detail}
                      </p>
                    </div>
                    <div className="flex items-center justify-end">
                      <Link
                        href={callout.href}
                        className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-wider bg-[#1F2440] hover:bg-[#E85D3D] text-[#FAF6F0] rounded-sm transition-colors"
                      >
                        <span>{callout.ctaLabel}</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Active & Seeded Séquestres */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-editorial text-2xl text-[#1F2440]">
                {isFr
                  ? `Vos projets en séquestre (${enrichedSequestres.length})`
                  : `Your séquestre agreements (${enrichedSequestres.length})`}
              </h2>
              <p className="text-xs text-[#6B7290]">
                {isFr
                  ? "Accédez au grand livre par mission, soumettez vos livrables ou testez le lien invité client."
                  : "Open any agreement ledger, submit deliverables, or preview the guest client workspace."}
              </p>
            </div>
            <Link
              href="/app/sequestres"
              className="inline-flex items-center gap-1 text-xs font-mono uppercase tracking-wider underline text-[#1F2440] hover:text-[#E85D3D]"
            >
              <span>
                {isFr ? "Filtrer toute la liste" : "Filter all agreements"}
              </span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {enrichedSequestres.length === 0 ? (
            <div className="bg-white border border-dashed border-[#1F2440]/30 p-10 rounded-sm text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#FAF6F0] border border-[#E0D7C9] mx-auto flex items-center justify-center text-[#E85D3D]">
                <FileCheck2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="font-editorial text-2xl text-[#1F2440]">
                  {isFr
                    ? "Aucun accord séquestre pour le moment"
                    : "No séquestre agreement yet"}
                </h3>
                <p className="text-xs text-[#6B7290] leading-relaxed">
                  {isFr
                    ? "Structurez votre premier accord par jalons (30 / 40 / 30 ou acompte + solde) et générez un lien invité pour votre client en moins de deux minutes."
                    : "Structure your first milestone agreement and generate a secure guest link for your client in under two minutes."}
                </p>
              </div>
              <Link
                href="/app/sequestres/new"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] text-xs font-mono uppercase tracking-wider rounded-sm"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isFr ? "Créer mon premier séquestre →" : "Create first séquestre →"}
                </span>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4">
              {enrichedSequestres.map((item) => {
                const totalMs = Math.max(1, item.milestones.length);
                const fundedProgressPct = Math.round(
                  (item.fundedOrReleasedCount / totalMs) * 100
                );
                const tierRateLabel =
                  item.sequestre.totalAmountCents <= 100_000
                    ? "0 % (≤ 1 000 €)"
                    : item.sequestre.relationshipTier === "TRUSTED"
                      ? "TRUSTED · 1,9 %"
                      : item.sequestre.relationshipTier === "PROVEN"
                        ? "PROVEN · 2,9 %"
                        : "NEW · 4,9 %";

                return (
                  <div
                    key={item.sequestre.id}
                    data-testid={`sequestre-card-${item.sequestre.id}`}
                    className="bg-white border border-[#1F2440]/20 hover:border-[#1F2440]/45 p-5 rounded-sm shadow-sm transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                  >
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          label={item.sequestre.status}
                          tone={
                            item.sequestre.status === "COMPLETED"
                              ? "success"
                              : item.sequestre.status === "ACTIVE"
                                ? "navy"
                                : "neutral"
                          }
                        />
                        <StatusBadge
                          label={item.fundingProjection}
                          tone={
                            item.fundingProjection === "FULLY_FUNDED"
                              ? "success"
                              : item.fundingProjection === "PARTIALLY_FUNDED"
                                ? "warning"
                                : "neutral"
                          }
                        />
                        {item.isDisputed && (
                          <StatusBadge label="DISPUTED" tone="danger" />
                        )}
                        <span className="font-mono tabular-nums text-xs text-[#6B7290]">
                          v{item.sequestre.currentVersion} ·{" "}
                          {item.sequestre.fundingMode === "ACOMPTE_30"
                            ? isFr
                              ? "Acompte 30 %"
                              : "30% Deposit"
                            : isFr
                              ? "100 % Intégral"
                              : "100% Upfront"}
                        </span>
                      </div>

                      <Link
                        href={`/app/sequestres/${item.sequestre.id}`}
                        className="font-editorial text-xl sm:text-2xl text-[#1F2440] hover:text-[#E85D3D] transition-colors block truncate"
                      >
                        {item.sequestre.title}
                      </Link>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6B7290]">
                        <span>
                          Client :{" "}
                          <strong className="text-[#1F2440]">
                            {item.client?.companyName ?? "Client"}
                          </strong>{" "}
                          ({item.client?.name})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[11px] px-2 py-0.5 bg-[#FAF6F0] border border-[#E0D7C9] rounded-sm text-[#1F2440]">
                          {isFr ? `Palier ${tierRateLabel}` : `Tier ${tierRateLabel}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[11px]">
                          {isFr
                            ? `${item.releasedCount}/${item.milestones.length} jalon(s) libéré(s)`
                            : `${item.releasedCount}/${item.milestones.length} milestone(s) released`}
                        </span>
                      </div>

                      {/* Milestone mini progress bar */}
                      <div className="flex items-center gap-3 pt-1 max-w-md">
                        <div className="flex-1 h-1.5 bg-[#FAF6F0] border border-[#1F2440]/10 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${fundedProgressPct}%` }}
                            className={`h-full transition-all ${
                              item.isDisputed
                                ? "bg-[#E85D3D]"
                                : item.sequestre.status === "COMPLETED"
                                  ? "bg-emerald-600"
                                  : "bg-[#1F2440]"
                            }`}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-[11px] text-[#6B7290] shrink-0">
                          {item.fundedOrReleasedCount}/{item.milestones.length}{" "}
                          {isFr ? "financés" : "funded"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#1F2440]/10 shrink-0">
                      <div className="lg:text-right mr-1">
                        <div className="font-mono tabular-nums text-lg sm:text-xl font-bold text-[#1F2440]">
                          {formatEurCents(
                            item.sequestre.totalAmountCents,
                            user.locale
                          )}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[#6B7290]">
                          {isFr ? "Frais estimés :" : "Est. fee:"}{" "}
                          {formatEurCents(
                            item.sequestre.estimatedFeeCents,
                            user.locale
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {item.demoClientToken && (
                          <>
                            <CopyButton
                              value={`/s/${item.demoClientToken}`}
                              resolveOrigin={true}
                              size="sm"
                              variant="subtle"
                              locale={user.locale}
                              label={isFr ? "Copier lien" : "Copy link"}
                              copiedLabel={isFr ? "Lien copié !" : "Copied!"}
                            />
                            <Link
                              href={`/s/${item.demoClientToken}`}
                              className="tango-btn-press inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono border border-[#1F2440]/30 hover:border-[#1F2440] hover:bg-[#FAF6F0] rounded-sm transition-colors"
                            >
                              <span>
                                {isFr ? "Vue Client Invité" : "Guest Client View"}
                              </span>
                              <ExternalLink
                                className="w-3 h-3"
                                aria-hidden="true"
                              />
                            </Link>
                          </>
                        )}

                        <Link
                          href={`/app/sequestres/${item.sequestre.id}`}
                          className="tango-btn-press px-4 py-2 bg-[#1F2440] hover:bg-[#E85D3D] text-[#FAF6F0] text-xs font-mono uppercase tracking-wider rounded-sm transition-colors"
                        >
                          {isFr ? "Ouvrir le séquestre →" : "Open séquestre →"}
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Scoped Recent Audit Trail */}
        <section className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-widest text-[#6B7290]">
                {isFr
                  ? "Piste d'Audit Immuable · Vos Dossiers"
                  : "Immutable Audit Trail · Your Agreements"}
              </span>
              <h2 className="font-editorial text-2xl text-[#1F2440]">
                {isFr ? "Journal d'activité récent" : "Recent activity log"}
              </h2>
            </div>
            <Link
              href="/app/notifications"
              className="text-xs font-mono uppercase underline text-[#6B7290] hover:text-[#1F2440]"
            >
              {isFr ? "Voir les notifications →" : "View notifications →"}
            </Link>
          </div>

          {recentAudits.length === 0 ? (
            <p className="text-xs font-mono text-[#6B7290]">
              {isFr
                ? "Aucun événement d'audit enregistré sur votre compte pour le moment."
                : "No audit event recorded on your account yet."}
            </p>
          ) : (
            <div className="divide-y divide-[#1F2440]/10 text-xs">
              {recentAudits.map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[11px] uppercase px-2 py-0.5 bg-[#FAF6F0] border border-[#E0D7C9] text-[#1F2440] rounded-sm shrink-0">
                      {log.actorRole}
                    </span>
                    <span className="text-[#1F2440] truncate">
                      {isFr ? log.summaryFr : log.summaryEn}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {log.sequestreId && (
                      <Link
                        href={`/app/sequestres/${log.sequestreId}`}
                        className="font-mono text-[11px] underline text-[#6B7290] hover:text-[#E85D3D]"
                      >
                        {isFr ? "Dossier" : "View"}
                      </Link>
                    )}
                    <span className="font-mono tabular-nums text-[#6B7290]">
                      {formatDateTimeLocale(log.createdAt, user.locale)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
