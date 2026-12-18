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

  const priorityCallouts: PriorityCallout[] = [];

  if (user.kycStatus !== "VERIFIED" || !user.businessName || !user.siret) {
    priorityCallouts.push({
      id: "kyc-onboarding",
      tone: "warning",
      eyebrow: isFr ? "Profil & KYC" : "Profile & KYC",
      title: isFr
        ? "Finaliser votre profil professionnel et statut KYC"
        : "Complete your business identity and KYC profile",
      detail: isFr
        ? `Statut actuel : ${user.kycStatus}. Requis pour vos accords versionnés.`
        : `Current status: ${user.kycStatus}. Required for versioned agreements.`,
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
        eyebrow: isFr ? "Médiation Humaine" : "Human Mediation",
        title: item.sequestre.title,
        detail: isFr
          ? `${item.openDisputeCount} litige ouvert. Les fonds du jalon concerné sont gelés.`
          : `${item.openDisputeCount} open dispute. Disputed funds remain frozen.`,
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
            ? "Ajustement demandé sur les critères binaires avant déblocage."
            : "Client requested an adjustment against binary acceptance criteria."),
        href: `/app/sequestres/${item.sequestre.id}`,
        ctaLabel: isFr ? "Soumettre la V2 →" : "Resubmit deliverable →",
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
          ? `Principal du Jalon ${fundedReadyMs.orderIndex} provisionné à 100 %. Déposez vos preuves.`
          : `Milestone ${fundedReadyMs.orderIndex} is 100% funded. Submit your deliverable packet.`,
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
          ? `${formatEurCents(submittedMs.amountCents, user.locale)} en attente d'approbation client.`
          : `${formatEurCents(submittedMs.amountCents, user.locale)} awaiting client sign-off.`,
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
              ? "Brouillon prêt à partager"
              : "Draft ready to share"
            : isFr
              ? "Attente signature & acompte"
              : "Awaiting acceptance & deposit",
        title: `${item.sequestre.title} (${item.client?.companyName ?? "Client"})`,
        detail: isFr
          ? `Accord v${item.sequestre.currentVersion} · ${formatEurCents(item.sequestre.totalAmountCents, user.locale)}. Lien invité sans compte.`
          : `Agreement v${item.sequestre.currentVersion} · ${formatEurCents(item.sequestre.totalAmountCents, user.locale)}. Zero-account guest link.`,
        href: `/app/sequestres/${item.sequestre.id}`,
        ctaLabel:
          item.sequestre.status === "DRAFT"
            ? isFr
              ? "Générer le lien →"
              : "Generate client link →"
            : isFr
              ? "Ouvrir & copier →"
              : "Open & copy link →",
      });
    }
  }

  return (
    <AppShell user={user}>
      <div className="space-y-8">
        {/* Executive Header & Quick Actions */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#141833]/10 pb-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-widest px-3 py-1 rounded-full bg-[#FF5436]/10 text-[#FF5436] font-semibold">
                {isFr
                  ? "Pilotage Freelance · Grand Livre"
                  : "Freelancer Workspace · Double-Entry"}
              </span>
              <StatusBadge
                label={`KYC ${user.kycStatus}`}
                tone={user.kycStatus === "VERIFIED" ? "success" : "warning"}
              />
            </div>
            <h1 className="font-editorial text-3xl sm:text-4xl text-[#141833] tracking-tight">
              {isFr
                ? `Bonjour, ${user.displayName}`
                : `Welcome back, ${user.displayName}`}
            </h1>
            <p className="text-xs sm:text-sm text-[#5E6687]">
              {user.businessName ? (
                <>
                  <strong className="font-semibold text-[#141833]">
                    {user.businessName}
                  </strong>
                  {user.siret ? ` · SIRET ${user.siret}` : ""} ·{" "}
                </>
              ) : null}
              {isFr
                ? `${enrichedSequestres.length} dossier(s) · Volume actif : `
                : `${enrichedSequestres.length} agreement(s) · Active volume: `}
              <span className="font-mono tabular-nums font-bold text-[#141833]">
                {formatEurCents(totalActiveContractValueCents, user.locale)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/app/clients"
              className="tango-btn-press inline-flex items-center gap-2 px-4 py-2.5 text-xs font-mono uppercase tracking-wider bg-white border border-[#141833]/15 hover:border-[#141833]/40 text-[#141833] rounded-full shadow-xs transition-all"
            >
              <Users className="w-3.5 h-3.5 text-[#635BFF]" aria-hidden="true" />
              <span>
                {isFr ? `Clients (${userClients.length})` : `Clients (${userClients.length})`}
              </span>
            </Link>
            <Link
              href="/app/sequestres/new"
              data-testid="dashboard-new-sequestre"
              className="tango-btn-coral inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-full"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{isFr ? "Créer un séquestre" : "New séquestre"}</span>
            </Link>
          </div>
        </div>

        {/* 4 Bento KPI Cards + Proportional Allocation Strip */}
        <section aria-label="Synthèse du grand livre" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Total Protected in Séquestre (Midnight Aurora Card) */}
            <div className="tango-aurora-card p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#FFB067] font-semibold">
                  {isFr ? "Principal sécurisé" : "Protected Principal"}
                </span>
                <span className="w-8 h-8 rounded-xl bg-white/10 border border-white/15 inline-flex items-center justify-center">
                  <ShieldCheck
                    className="w-4 h-4 text-[#FFB067]"
                    aria-hidden="true"
                  />
                </span>
              </div>
              <div>
                <div
                  data-testid="dashboard-secured-principal"
                  className="font-mono tabular-nums text-2xl sm:text-[28px] font-bold tracking-tight text-white"
                >
                  {formatEurCents(balances.securedPrincipalCents, user.locale)}
                </div>
                <div className="font-mono tabular-nums text-[11px] text-[#A5AED0] mt-1">
                  {readyToDeliverCount > 0
                    ? isFr
                      ? `${readyToDeliverCount} jalon(s) prêt(s) à livrer`
                      : `${readyToDeliverCount} milestone(s) ready to deliver`
                    : isFr
                      ? "Cantonné en partie double"
                      : "Ring-fenced in double-entry ledger"}
                </div>
              </div>
            </div>

            {/* 2. Pending Client Action / Releasable */}
            <div className="tango-bento-card p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#5E6687] font-semibold">
                  {isFr ? "Libérable & En revue" : "Releasable & In Review"}
                </span>
                <span className="w-8 h-8 rounded-xl bg-[#635BFF]/10 border border-[#635BFF]/20 inline-flex items-center justify-center">
                  <Clock
                    className="w-4 h-4 text-[#635BFF]"
                    aria-hidden="true"
                  />
                </span>
              </div>
              <div>
                <div
                  data-testid="dashboard-releasable-principal"
                  className="font-mono tabular-nums text-2xl sm:text-[28px] font-bold text-[#141833] tracking-tight"
                >
                  {formatEurCents(balances.releasablePrincipalCents, user.locale)}
                </div>
                <div className="font-mono tabular-nums text-[11px] text-[#5E6687] mt-1">
                  {inClientReviewCount > 0
                    ? isFr
                      ? `${inClientReviewCount} livrable(s) soumis (${formatEurCents(pendingActionOrReleasableCents, user.locale)})`
                      : `${inClientReviewCount} deliverable(s) in review (${formatEurCents(pendingActionOrReleasableCents, user.locale)})`
                    : isFr
                      ? "Aucun livrable en attente"
                      : "No deliverable awaiting sign-off"}
                </div>
              </div>
            </div>

            {/* 3. Released Funds (Cumulative) */}
            <div className="tango-bento-card p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-emerald-700 font-semibold">
                  {isFr ? "Libéré (Cumulé)" : "Released (Total)"}
                </span>
                <span className="w-8 h-8 rounded-xl bg-[#10B981]/12 border border-[#10B981]/25 inline-flex items-center justify-center">
                  <CheckCircle2
                    className="w-4 h-4 text-[#10B981]"
                    aria-hidden="true"
                  />
                </span>
              </div>
              <div>
                <div
                  data-testid="dashboard-released-principal"
                  className="font-mono tabular-nums text-2xl sm:text-[28px] font-bold text-emerald-800 tracking-tight"
                >
                  {formatEurCents(balances.releasedPrincipalCents, user.locale)}
                </div>
                <div className="font-mono tabular-nums text-[11px] text-emerald-700/85 mt-1">
                  {isFr
                    ? "Libérations confirmées au centime près"
                    : "Confirmed milestone payouts"}
                </div>
              </div>
            </div>

            {/* 4. Refunded & Open Disputes */}
            <div className="tango-bento-card p-5 flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#5E6687] font-semibold">
                  {isFr ? "Remboursé & Litiges" : "Refunded & Disputes"}
                </span>
                <span
                  className={`w-8 h-8 rounded-xl inline-flex items-center justify-center border ${
                    openDisputesTotal > 0
                      ? "bg-[#FF5436]/12 border-[#FF5436]/25"
                      : "bg-[#141833]/5 border-[#141833]/10"
                  }`}
                >
                  <AlertTriangle
                    className={`w-4 h-4 ${
                      openDisputesTotal > 0 ? "text-[#FF5436]" : "text-[#5E6687]"
                    }`}
                    aria-hidden="true"
                  />
                </span>
              </div>
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <div
                    data-testid="dashboard-refunded-principal"
                    className="font-mono tabular-nums text-2xl sm:text-[28px] font-bold text-[#141833] tracking-tight"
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
                <div className="font-mono tabular-nums text-[11px] text-[#5E6687] mt-1">
                  {openDisputesTotal > 0
                    ? isFr
                      ? "Médiation humaine active"
                      : "Human mediation active"
                    : isFr
                      ? "Aucun litige actif"
                      : "Zero active disputes"}
                </div>
              </div>
            </div>
          </div>

          {/* Visual Proportional Capital Allocation Bar */}
          <div className="tango-bento-card px-5 py-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="uppercase tracking-wider text-[#141833] font-semibold">
                {isFr
                  ? "Répartition visuelle du grand livre"
                  : "Confirmed Ledger Allocation"}
              </span>
              <span className="inline-flex items-center gap-1.5 tabular-nums text-emerald-700 font-medium">
                {balances.isBalanced
                  ? isFr
                    ? "✓ Débits = Crédits"
                    : "✓ Debits = Credits"
                  : isFr
                    ? "Vérification requise"
                    : "Check required"}
              </span>
            </div>

            <div
              className="h-3 w-full rounded-full bg-[#FFF6ED] border border-[#141833]/10 overflow-hidden flex"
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
                      className="bg-[#635BFF] h-full transition-all"
                      title={`Sécurisé: ${pctSecured}%`}
                    />
                  )}
                  {pctReleasable > 0 && (
                    <div
                      style={{ width: `${pctReleasable}%` }}
                      className="bg-[#FFB067] h-full transition-all"
                      title={`Libérable: ${pctReleasable}%`}
                    />
                  )}
                  {pctReleased > 0 && (
                    <div
                      style={{ width: `${pctReleased}%` }}
                      className="bg-[#10B981] h-full transition-all"
                      title={`Libéré: ${pctReleased}%`}
                    />
                  )}
                  {pctRefunded > 0 && (
                    <div
                      style={{ width: `${pctRefunded}%` }}
                      className="bg-[#FF5436] h-full transition-all"
                      title={`Remboursé: ${pctRefunded}%`}
                    />
                  )}
                </>
              ) : (
                <div className="w-full h-full bg-[#EFE7DA]/60" />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] font-mono tabular-nums text-[#5E6687]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#635BFF]" />
                {isFr ? "Sécurisé" : "Secured"} ({pctSecured} %)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFB067]" />
                {isFr ? "Libérable" : "Releasable"} ({pctReleasable} %)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" />
                {isFr ? "Libéré" : "Released"} ({pctReleased} %)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF5436]" />
                {isFr ? "Remboursé" : "Refunded"} ({pctRefunded} %)
              </span>
            </div>
          </div>
        </section>

        {/* Smart Priority Actions / Next Steps */}
        {priorityCallouts.length > 0 && (
          <section
            aria-label={isFr ? "Actions prioritaires" : "Priority actions"}
            className="space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles
                  className="w-4 h-4 text-[#FF5436]"
                  aria-hidden="true"
                />
                <h2 className="font-editorial text-2xl text-[#141833]">
                  {isFr
                    ? `À traiter maintenant (${priorityCallouts.length})`
                    : `Priority next steps (${priorityCallouts.length})`}
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {priorityCallouts.map((callout) => {
                const badgeStyle =
                  callout.tone === "danger"
                    ? "bg-[#FF5436]/12 text-[#C83218]"
                    : callout.tone === "coral"
                      ? "bg-[#FF5436]/10 text-[#FF5436]"
                      : callout.tone === "warning"
                        ? "bg-amber-500/15 text-amber-800"
                        : "bg-[#635BFF]/10 text-[#635BFF]";

                return (
                  <div
                    key={callout.id}
                    className="tango-bento-interactive p-5 flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-1.5">
                      <span
                        className={`inline-block font-mono text-[10px] uppercase tracking-wider font-semibold px-2.5 py-0.5 rounded-full ${badgeStyle}`}
                      >
                        {callout.eyebrow}
                      </span>
                      <h3 className="font-semibold text-sm text-[#141833] font-sans">
                        {callout.title}
                      </h3>
                      <p className="text-xs text-[#5E6687] leading-relaxed">
                        {callout.detail}
                      </p>
                    </div>
                    <div className="flex items-center justify-end">
                      <Link
                        href={callout.href}
                        className="tango-btn-press inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-mono uppercase tracking-wider bg-[#141833] hover:bg-[#FF5436] text-white rounded-full transition-colors"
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
              <h2 className="font-editorial text-2xl text-[#141833]">
                {isFr
                  ? `Vos accords en séquestre (${enrichedSequestres.length})`
                  : `Your séquestre agreements (${enrichedSequestres.length})`}
              </h2>
            </div>
            <Link
              href="/app/sequestres"
              className="inline-flex items-center gap-1 text-xs font-mono uppercase tracking-wider text-[#635BFF] hover:text-[#FF5436] font-semibold"
            >
              <span>
                {isFr ? "Filtrer toute la liste" : "Filter all agreements"}
              </span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>

          {enrichedSequestres.length === 0 ? (
            <div className="tango-bento-card border-dashed p-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#FF5436]/10 border border-[#FF5436]/20 mx-auto flex items-center justify-center text-[#FF5436]">
                <FileCheck2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="space-y-1 max-w-md mx-auto">
                <h3 className="font-editorial text-2xl text-[#141833]">
                  {isFr
                    ? "Aucun accord séquestre pour le moment"
                    : "No séquestre agreement yet"}
                </h3>
                <p className="text-xs text-[#5E6687] leading-relaxed">
                  {isFr
                    ? "Structurez votre premier accord par jalons et partagez un lien invité sans compte en 2 minutes."
                    : "Structure your first milestone agreement and share a zero-account guest link in 2 minutes."}
                </p>
              </div>
              <Link
                href="/app/sequestres/new"
                className="tango-btn-coral inline-flex items-center gap-2 px-5 py-2.5 text-xs font-mono uppercase tracking-wider rounded-full"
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
                const tierRateLabel = isFr
                  ? "4,9 % HT / jalon"
                  : "4.9% HT / milestone";

                return (
                  <div
                    key={item.sequestre.id}
                    data-testid={`sequestre-card-${item.sequestre.id}`}
                    className="tango-bento-interactive p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                  >
                    <div className="space-y-2.5 min-w-0 flex-1">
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
                        <span className="font-mono tabular-nums text-xs text-[#5E6687]">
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
                        className="font-editorial text-xl sm:text-2xl text-[#141833] hover:text-[#FF5436] transition-colors block truncate"
                      >
                        {item.sequestre.title}
                      </Link>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5E6687]">
                        <span>
                          Client :{" "}
                          <strong className="text-[#141833]">
                            {item.client?.companyName ?? "Client"}
                          </strong>{" "}
                          ({item.client?.name})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-[11px] px-2.5 py-0.5 bg-[#FFF6ED] border border-[#EFE7DA] rounded-full text-[#141833]">
                          {tierRateLabel}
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
                        <div className="flex-1 h-2 bg-[#FFF6ED] border border-[#141833]/10 rounded-full overflow-hidden">
                          <div
                            style={{ width: `${fundedProgressPct}%` }}
                            className={`h-full rounded-full transition-all ${
                              item.isDisputed
                                ? "bg-[#FF5436]"
                                : item.sequestre.status === "COMPLETED"
                                  ? "bg-[#10B981]"
                                  : "bg-[#635BFF]"
                            }`}
                          />
                        </div>
                        <span className="font-mono tabular-nums text-[11px] text-[#5E6687] shrink-0">
                          {item.fundedOrReleasedCount}/{item.milestones.length}{" "}
                          {isFr ? "financés" : "funded"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-[#141833]/10 shrink-0">
                      <div className="lg:text-right mr-1">
                        <div className="font-mono tabular-nums text-lg sm:text-xl font-bold text-[#141833]">
                          {formatEurCents(
                            item.sequestre.totalAmountCents,
                            user.locale
                          )}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-[#5E6687]">
                          {isFr ? "Frais HT :" : "Fee HT:"}{" "}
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
                              className="tango-btn-press inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono border border-[#141833]/20 hover:border-[#141833] hover:bg-[#FFF6ED] rounded-full transition-colors"
                            >
                              <span>
                                {isFr ? "Vue Client" : "Client View"}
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
                          className="tango-btn-press px-4 py-2 bg-[#141833] hover:bg-[#FF5436] text-white text-xs font-mono uppercase tracking-wider rounded-full transition-colors"
                        >
                          {isFr ? "Ouvrir →" : "Open →"}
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
        <section className="tango-bento-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] uppercase tracking-widest text-[#635BFF] font-semibold">
                {isFr ? "Piste d'Audit Immuable" : "Immutable Audit Trail"}
              </span>
              <h2 className="font-editorial text-2xl text-[#141833]">
                {isFr ? "Activité récente" : "Recent activity"}
              </h2>
            </div>
            <Link
              href="/app/notifications"
              className="text-xs font-mono uppercase text-[#635BFF] hover:text-[#FF5436] font-semibold"
            >
              {isFr ? "Notifications →" : "Notifications →"}
            </Link>
          </div>

          {recentAudits.length === 0 ? (
            <p className="text-xs font-mono text-[#5E6687]">
              {isFr
                ? "Aucun événement enregistré pour le moment."
                : "No audit event recorded yet."}
            </p>
          ) : (
            <div className="divide-y divide-[#141833]/8 text-xs">
              {recentAudits.map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-[10px] uppercase px-2.5 py-0.5 bg-[#FFF6ED] border border-[#EFE7DA] text-[#141833] rounded-full shrink-0 font-semibold">
                      {log.actorRole}
                    </span>
                    <span className="text-[#141833] truncate">
                      {isFr ? log.summaryFr : log.summaryEn}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {log.sequestreId && (
                      <Link
                        href={`/app/sequestres/${log.sequestreId}`}
                        className="font-mono text-[11px] underline text-[#635BFF] hover:text-[#FF5436]"
                      >
                        {isFr ? "Dossier" : "View"}
                      </Link>
                    )}
                    <span className="font-mono tabular-nums text-[#5E6687]">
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
