"use client";

import React, { useState } from "react";
import { Building2, CheckCircle2, Clock, Landmark, ShieldCheck, XCircle } from "lucide-react";

interface Props {
  onboardingId: string;
  accountId: string;
  companyName: string;
  siret: string;
  email: string;
}

export function LemonwayOnboardingPortalClient({
  onboardingId,
  accountId,
  companyName,
  siret,
  email,
}: Props) {
  const [selectedRib, setSelectedRib] = useState<
    "BNP_FR_0189" | "QONTO_FR_4421" | "SG_FR_7732"
  >("BNP_FR_0189");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const ribOptions = [
    {
      id: "BNP_FR_0189" as const,
      bank: "BNP Paribas Professionnels (FR)",
      maskedIban: "FR76 •••• •••• •••• 0189",
      bic: "BNPAFRPPXXX",
    },
    {
      id: "QONTO_FR_4421" as const,
      bank: "Qonto / Olinda SAS (FR)",
      maskedIban: "FR76 •••• •••• •••• 4421",
      bic: "QNTOFRP1XXX",
    },
    {
      id: "SG_FR_7732" as const,
      bank: "Société Générale Entreprises (FR)",
      maskedIban: "FR76 •••• •••• •••• 7732",
      bic: "SOGEFRPPXXX",
    },
  ];

  async function submitOnboarding(outcome: "VERIFIED" | "PENDING" | "REJECTED") {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/lemonway-emulator/hosted-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "complete_hosted_onboarding",
          onboardingId,
          selectedIbanProfile: selectedRib,
          outcome,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        returnUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.returnUrl) {
        throw new Error(data.error ?? "Erreur lors de l'onboarding Lemonway");
      }
      window.location.assign(data.returnUrl);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Échec de synchronisation KYC"
      );
      setSubmitting(false);
    }
  }

  return (
    <div
      className="min-h-screen bg-[#0D1021] text-white py-10 px-4"
      data-testid="lemonway-onboarding-portal-page"
    >
      <div className="max-w-xl w-full mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-white/12 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/18 border border-emerald-400/35 text-emerald-300">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-emerald-300">
                LEMONWAY ONLINE ONBOARDING · SANDBOX KYB / KYC
              </p>
              <p className="text-xs text-white/65">
                Vérification réglementaire bénéficiaire & RIB de versement SEPA (CIB 16568)
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-[20px] bg-white text-[#15182B] p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="border-b border-[#15182B]/10 pb-4 space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#5E6582]">
              Portefeuille Bénéficiaire Lemonway
            </p>
            <h1 className="font-serif text-2xl text-[#15182B] flex items-center gap-2">
              <Building2 className="h-5 w-5 text-[#FF5A36]" />
              {companyName}
            </h1>
            <p className="font-mono text-xs text-[#5E6582]">
              Account ID : <span className="text-[#15182B] font-semibold">{accountId}</span> · SIRET {siret} · {email}
            </p>
          </div>

          <div className="rounded-2xl bg-[#FAF6F0] border border-[#15182B]/10 p-4 space-y-2 text-xs">
            <p className="font-mono uppercase tracking-[0.1em] text-[#15182B] font-semibold">
              Pièces justificatives pré-chargées (Sandbox KYB)
            </p>
            <ul className="space-y-1 text-[#5E6582]">
              <li>✓ Extrait INSEE / Avis de situation SIRENE ({siret})</li>
              <li>✓ Pièce d&apos;identité du dirigeant / bénéficiaire effectif</li>
              <li>✓ Contrôle LCB-FT / Gel des avoirs opéré côté Lemonway</li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <p className="font-mono text-xs uppercase tracking-[0.1em] text-[#5E6582]">
              Sélectionnez un RIB professionnel de test (Statut 5 — Versements Money-Out)
            </p>
            {ribOptions.map((rib) => {
              const active = selectedRib === rib.id;
              return (
                <button
                  key={rib.id}
                  type="button"
                  onClick={() => setSelectedRib(rib.id)}
                  className={`w-full text-left rounded-2xl border p-3.5 transition-all ${
                    active
                      ? "border-[#FF5A36] bg-[#FF5A36]/6 ring-2 ring-[#FF5A36]/20"
                      : "border-[#15182B]/12 hover:border-[#15182B]/30"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#15182B]">
                      <Landmark className="h-4 w-4 text-[#FF5A36]" />
                      {rib.bank}
                    </span>
                    <span className="font-mono text-[11px] text-[#5E6582]">
                      {rib.bic}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-[#5E6582] mt-1">
                    IBAN masqué transmis à Tango : <span className="text-[#15182B] font-medium">{rib.maskedIban}</span>
                  </p>
                </button>
              );
            })}
          </div>

          {errorMsg ? (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
              {errorMsg}
            </div>
          ) : null}

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              data-testid="lw-onboarding-approve-btn"
              onClick={() => submitOnboarding("VERIFIED")}
              className="w-full rounded-xl bg-[#FF5A36] hover:bg-[#E84D2B] disabled:opacity-60 text-white font-medium py-3.5 px-5 text-sm shadow-md transition-all flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="h-4 w-4" />
              {submitting
                ? "Validation KYC Niveau 2 & Webhook Lemonway…"
                : "Valider le KYC Niveau 2 & Activer l'IBAN (Statut 5)"}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting}
                data-testid="lw-onboarding-pending-btn"
                onClick={() => submitOnboarding("PENDING")}
                className="rounded-xl border border-[#15182B]/15 hover:bg-[#15182B]/5 py-2.5 px-3 text-xs font-medium text-[#15182B] flex items-center justify-center gap-1.5"
              >
                <Clock className="h-3.5 w-3.5 text-amber-600" />
                Simuler revue en cours
              </button>
              <button
                type="button"
                disabled={submitting}
                data-testid="lw-onboarding-reject-btn"
                onClick={() => submitOnboarding("REJECTED")}
                className="rounded-xl border border-[#15182B]/15 hover:bg-[#15182B]/5 py-2.5 px-3 text-xs font-medium text-[#5E6582] flex items-center justify-center gap-1.5"
              >
                <XCircle className="h-3.5 w-3.5 text-red-600" />
                Simuler rejet KYC
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
