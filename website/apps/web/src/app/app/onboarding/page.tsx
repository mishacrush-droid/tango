import React from "react";
import Link from "next/link";
import { requireFreelancerUser } from "@/lib/server";
import { AppShell } from "@/components/AppShell";
import { OnboardingFormClient } from "@/components/OnboardingFormClient";

export default async function OnboardingPage() {
  const user = await requireFreelancerUser();
  const isFr = user.locale !== "en";

  return (
    <AppShell user={user}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1F2440]/15 pb-5">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
              {isFr
                ? "Identité Professionnelle & Statut de Compte"
                : "Business Identity & Account Verification"}
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl mt-1 text-[#1F2440]">
              {isFr
                ? "Profil Freelance & Éligibilité aux Encaissements"
                : "Freelancer Profile & Payout Readiness"}
            </h1>
            <p className="text-xs sm:text-sm text-[#6B7290] mt-1">
              {isFr
                ? "Ces informations sont scellées dans l'empreinte SHA-256 de vos accords de séquestre et reprises sur vos factures proforma."
                : "These details are sealed into the SHA-256 snapshot of your séquestre agreements and proforma invoices."}
            </p>
          </div>
          <Link
            href="/app"
            className="text-xs font-mono uppercase tracking-wider text-[#6B7290] hover:text-[#1F2440]"
          >
            {isFr ? "← Tableau de bord" : "← Back to dashboard"}
          </Link>
        </div>

        <OnboardingFormClient user={user} />
      </div>
    </AppShell>
  );
}
