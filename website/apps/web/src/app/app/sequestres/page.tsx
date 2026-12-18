import React from "react";
import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { Plus } from "lucide-react";
import {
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
import { getInitializedService, requireFreelancerUser } from "@/lib/server";
import { AppShell } from "@/components/AppShell";
import { SequestreListFilterClient } from "@/components/SequestreListFilterClient";

export default async function SequestresListPage() {
  const user = await requireFreelancerUser();
  const isFr = user.locale !== "en";
  const service = await getInitializedService();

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

  const entries = await Promise.all(
    userSequestres.map(async (s) => {
      const ms = await service.db
        .select()
        .from(milestones)
        .where(eq(milestones.sequestreId, s.id));
      const ds = await service.db
        .select()
        .from(disputes)
        .where(eq(disputes.sequestreId, s.id));
      const c = clientMap.get(s.clientId);

      let validDemoClientToken: string | null = null;
      if (isTestWorkspace && s.status !== "DRAFT") {
        const candidate = deriveDeterministicDemoClientToken(s.id);
        if (validTokenHashes.has(candidate.tokenHash)) {
          validDemoClientToken = candidate.rawToken;
        }
      }

      const milestoneTotalCount = ms.length;
      const milestoneFundedCount = ms.filter(
        (m) => m.fundedCents >= m.amountCents || m.status === "RELEASED"
      ).length;
      const milestoneReleasedCount = ms.filter(
        (m) => m.status === "RELEASED"
      ).length;

      return {
        id: s.id,
        title: s.title,
        clientCompany: c?.companyName ?? "Société",
        clientName: c?.name ?? "Client",
        totalAmountCents: s.totalAmountCents,
        estimatedFeeCents: s.estimatedFeeCents,
        fundingMode: s.fundingMode,
        relationshipTier: s.relationshipTier,
        status: s.status,
        fundingProjection: deriveFundingProjection(s.totalAmountCents, ms),
        isDisputed: deriveSequestreDisputedBadge(ds),
        currentVersion: s.currentVersion,
        milestoneTotalCount,
        milestoneFundedCount,
        milestoneReleasedCount,
        updatedAtIso: s.updatedAt.toISOString(),
        demoClientToken: validDemoClientToken,
      };
    })
  );

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2440]/15 pb-5">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
              {isFr
                ? "Accords Versionnés & Jalons"
                : "Versioned Agreements & Milestones"}
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl mt-1 text-[#1F2440]">
              {isFr ? "Tous vos séquestres" : "All your séquestre agreements"}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7290] mt-1">
              {isFr
                ? "Filtrez par état de financement, recherchez un client ou accédez directement à l'espace invité."
                : "Filter by funding state, search by client, or copy the secure guest link."}
            </p>
          </div>
          <Link
            href="/app/sequestres/new"
            className="tango-btn-press inline-flex items-center gap-2 px-5 py-2.5 bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] text-sm font-medium rounded-full shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{isFr ? "+ Nouveau séquestre" : "+ New séquestre"}</span>
          </Link>
        </div>

        <SequestreListFilterClient items={entries} locale={user.locale} />
      </div>
    </AppShell>
  );
}
