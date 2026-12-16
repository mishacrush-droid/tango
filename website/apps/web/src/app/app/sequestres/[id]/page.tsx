import React from "react";
import Link from "next/link";
import {
  AuthorizationError,
  deriveDeterministicDemoClientToken,
} from "@tango/db";
import { getInitializedService, requireFreelancerUser } from "@/lib/server";
import { AppShell } from "@/components/AppShell";
import { SequestreDetailClient } from "@/components/SequestreDetailClient";

export default async function SequestreDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireFreelancerUser();
  const isFr = user.locale !== "en";
  const { id } = await params;
  const service = await getInitializedService();

  try {
    const detail = await service.getSequestreDetailForFreelancer({
      sequestreId: id,
      freelancerId: user.id,
    });

    let demoClientToken: string | null = null;
    if (
      (user.isSandbox || user.isDemoPersona) &&
      detail.sequestre.status !== "DRAFT"
    ) {
      const candidate = deriveDeterministicDemoClientToken(id);
      try {
        await service.getSequestreDetailForClientToken(candidate.rawToken);
        demoClientToken = candidate.rawToken;
      } catch {
        demoClientToken = null;
      }
    }

    return (
      <AppShell user={user}>
        <SequestreDetailClient
          detail={detail}
          demoClientToken={demoClientToken}
          locale={user.locale}
        />
      </AppShell>
    );
  } catch (err) {
    const isForbidden = err instanceof AuthorizationError;
    return (
      <AppShell user={user}>
        <div
          data-testid="sequestre-access-denied"
          role="alert"
          className="bg-white border border-[#E85D3D] p-8 rounded-sm max-w-2xl mx-auto space-y-4 shadow-sm"
        >
          <span className="font-mono text-xs uppercase text-[#E85D3D]">
            {isForbidden
              ? "403 · Accès Non Autorisé / Permission Denied"
              : isFr
                ? "404 · Séquestre Introuvable"
                : "404 · Agreement Not Found"}
          </span>
          <h1 className="font-editorial text-3xl text-[#1F2440]">
            {isFr
              ? "Vous n'avez pas accès à ce séquestre"
              : "You do not have access to this séquestre"}
          </h1>
          <p className="text-sm text-[#6B7290] leading-relaxed">
            {isFr
              ? "L'isolation par propriétaire (object-level authorization) interdit à un freelance de consulter ou modifier le séquestre d'un autre compte."
              : "Strict object-level authorization prevents accessing or mutating another freelancer's séquestre agreement."}
          </p>
          <Link
            href="/app/sequestres"
            className="tango-btn-press inline-block px-4 py-2 bg-[#1F2440] hover:bg-[#E85D3D] text-[#FAF6F0] text-xs font-mono uppercase rounded-sm transition-colors"
          >
            {isFr ? "← Retour à mes séquestres" : "← Back to my agreements"}
          </Link>
        </div>
      </AppShell>
    );
  }
}
