import React from "react";
import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { clients } from "@tango/db";
import { getInitializedService, requireFreelancerUser } from "@/lib/server";
import { AppShell } from "@/components/AppShell";
import { CreateSequestreWizard } from "@/components/CreateSequestreWizard";

export default async function NewSequestrePage({
  searchParams,
}: {
  searchParams?: Promise<{ clientId?: string }>;
}) {
  const user = await requireFreelancerUser();
  const isFr = user.locale !== "en";
  const resolvedParams = searchParams ? await searchParams : {};
  const service = await getInitializedService();

  const userClients = await service.db
    .select()
    .from(clients)
    .where(eq(clients.freelancerId, user.id))
    .orderBy(desc(clients.createdAt));

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2440]/15 pb-5">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
              {isFr
                ? "Nouveau Séquestre · Création Guidée"
                : "New Séquestre · Guided Builder"}
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl mt-1 text-[#1F2440]">
              {isFr
                ? "Structurer un accord par jalons et acompte"
                : "Structure a milestone & deposit agreement"}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7290] mt-1">
              {isFr
                ? "Définissez un périmètre clair, choisissez un modèle de jalons équilibré au centime près et générez la Version 1 immuable."
                : "Define scope, apply cent-accurate milestone presets, and generate immutable Agreement Version 1."}
            </p>
          </div>
          <Link
            href="/app/sequestres"
            className="text-xs font-mono uppercase tracking-wider text-[#6B7290] hover:text-[#1F2440]"
          >
            {isFr ? "← Retour aux séquestres" : "← Back to agreements"}
          </Link>
        </div>

        <CreateSequestreWizard
          clients={userClients}
          initialClientId={resolvedParams.clientId}
          locale={user.locale}
          freelancerBusinessName={user.businessName || user.displayName}
        />
      </div>
    </AppShell>
  );
}
