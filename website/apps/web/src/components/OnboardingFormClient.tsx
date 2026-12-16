"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import type { KycStatus } from "@tango/domain";
import { StatusBadge } from "@tango/ui";
import {
  InlineToastBanner,
  MilestoneStepper,
  useToast,
  type MilestoneStepItem,
} from "@/components/ui";

export function OnboardingFormClient({
  user,
}: {
  user: {
    id: string;
    email?: string;
    displayName: string;
    businessName: string;
    siret: string;
    address: string;
    kycStatus: KycStatus;
    pspAccountId: string | null;
    locale: "fr" | "en";
  };
}) {
  const router = useRouter();
  const toast = useToast();
  const isFr = user.locale !== "en";

  const [displayName, setDisplayName] = useState(user.displayName);
  const [businessName, setBusinessName] = useState(user.businessName);
  const [siret, setSiret] = useState(user.siret);
  const [address, setAddress] = useState(user.address);
  const [simulateKycStatus, setSimulateKycStatus] = useState<KycStatus>(
    user.kycStatus === "NOT_STARTED" ? "VERIFIED" : user.kycStatus
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const identityDone = Boolean(displayName.trim().length >= 2);
  const companyDone = Boolean(
    businessName.trim().length >= 2 && siret.trim().length >= 5
  );
  const addressDone = Boolean(address.trim().length >= 5);
  const kycDone = simulateKycStatus === "VERIFIED";

  const completedCount = [
    identityDone,
    companyDone,
    addressDone,
    kycDone,
  ].filter(Boolean).length;

  const readinessSteps: MilestoneStepItem[] = [
    {
      id: "identity",
      label: isFr ? "Identité civile" : "Legal Representative",
      sublabel: displayName || (isFr ? "À renseigner" : "Required"),
      status: identityDone ? "completed" : "current",
    },
    {
      id: "company",
      label: isFr ? "Structure & SIRET" : "Entity & SIRET",
      sublabel: businessName || (isFr ? "Raison sociale" : "Business name"),
      meta: siret ? "SIRET ✓" : undefined,
      status: companyDone ? "completed" : "current",
    },
    {
      id: "address",
      label: isFr ? "Siège professionnel" : "Registered Address",
      sublabel: address || (isFr ? "Adresse requise" : "Address required"),
      status: addressDone ? "completed" : "upcoming",
    },
    {
      id: "kyc",
      label: isFr ? "Vérification Compte" : "Account Verification",
      sublabel: isFr ? "Éligibilité Mode Test" : "Test Mode status",
      meta: simulateKycStatus,
      status:
        simulateKycStatus === "VERIFIED"
          ? "completed"
          : simulateKycStatus === "REJECTED"
            ? "danger"
            : simulateKycStatus === "PENDING"
              ? "warning"
              : "upcoming",
    },
  ];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const res = await fetch("/api/app/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: displayName.trim(),
          businessName: businessName.trim(),
          siret: siret.trim(),
          address: address.trim(),
          simulateKycStatus,
        }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        const errMsg = data.error ?? "Erreur lors de la sauvegarde";
        setError(errMsg);
        toast.error(isFr ? "Échec de sauvegarde" : "Save failed", errMsg);
      } else {
        const msg = isFr
          ? "Profil professionnel et statut KYC simulé enregistrés avec succès."
          : "Business profile and simulated KYC status saved.";
        setSavedMsg(msg);
        toast.success(isFr ? "Profil mis à jour" : "Profile updated", msg);
        router.refresh();
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Erreur réseau";
      setError(errMsg);
      toast.error(isFr ? "Erreur réseau" : "Network error", errMsg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <MilestoneStepper
        steps={readinessSteps}
        size="sm"
        ariaLabel={
          isFr ? "Progression du dossier freelance" : "Onboarding progress"
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleSave}
          data-testid="onboarding-form"
          className="lg:col-span-7 bg-white border border-[#1F2440]/20 p-6 sm:p-8 rounded-sm space-y-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
                {isFr
                  ? `Complétude : ${completedCount}/4 critères validés`
                  : `Readiness: ${completedCount}/4 verified`}
              </span>
              <h2 className="font-editorial text-2xl mt-0.5 text-[#1F2440]">
                {isFr
                  ? "Coordonnées légales & Simulation KYC"
                  : "Legal Details & KYC Simulator"}
              </h2>
            </div>
            <StatusBadge
              label={`KYC ${simulateKycStatus}`}
              tone={
                simulateKycStatus === "VERIFIED"
                  ? "success"
                  : simulateKycStatus === "REJECTED"
                    ? "danger"
                    : "warning"
              }
            />
          </div>

          {error && (
            <InlineToastBanner
              tone="error"
              message={error}
              onDismiss={() => setError(null)}
            />
          )}

          {savedMsg && (
            <InlineToastBanner
              tone="success"
              data-testid="onboarding-saved-banner"
              message={savedMsg}
              onDismiss={() => setSavedMsg(null)}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="onb-name"
                className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
              >
                {isFr ? "Nom complet *" : "Full name *"}
              </label>
              <input
                id="onb-name"
                data-testid="onb-name"
                required
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3 py-2 border border-[#1F2440]/30 text-sm rounded-sm"
              />
            </div>

            <div>
              <label
                htmlFor="onb-business"
                className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
              >
                {isFr
                  ? "Raison sociale / Nom commercial *"
                  : "Business / Studio name *"}
              </label>
              <input
                id="onb-business"
                data-testid="onb-business"
                required
                type="text"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="Studio Moreau Design EURL"
                className="w-full px-3 py-2 border border-[#1F2440]/30 text-sm rounded-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="onb-siret"
                className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
              >
                {isFr
                  ? "SIRET (Fictif autorisé en démo) *"
                  : "SIRET (Synthetic allowed in demo) *"}
              </label>
              <input
                id="onb-siret"
                data-testid="onb-siret"
                required
                type="text"
                value={siret}
                onChange={(e) => setSiret(e.target.value)}
                placeholder="892 411 302 00018"
                className="w-full px-3 py-2 border border-[#1F2440]/30 text-sm font-mono tabular-nums rounded-sm"
              />
            </div>

            <div>
              <label
                htmlFor="onb-kyc"
                className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
              >
                {isFr ? "Statut de vérification (Mode Test)" : "Verification status (Test Mode)"}
              </label>
              <select
                id="onb-kyc"
                data-testid="onb-kyc"
                value={simulateKycStatus}
                onChange={(e) =>
                  setSimulateKycStatus(e.target.value as KycStatus)
                }
                className="w-full px-3 py-2 border border-[#1F2440]/30 text-sm bg-white rounded-sm"
              >
                <option value="VERIFIED">
                  {isFr
                    ? "VERIFIED (Compte vérifié — Prêt)"
                    : "VERIFIED (Verified — Ready)"}
                </option>
                <option value="PENDING">
                  {isFr
                    ? "PENDING (Vérification en cours)"
                    : "PENDING (Verification in review)"}
                </option>
                <option value="REJECTED">
                  {isFr
                    ? "REJECTED (Justificatif à compléter)"
                    : "REJECTED (Additional document needed)"}
                </option>
                <option value="NOT_STARTED">
                  {isFr
                    ? "NOT_STARTED (Non démarré)"
                    : "NOT_STARTED (Not started)"}
                </option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="onb-address"
              className="block text-xs font-mono uppercase text-[#6B7290] mb-1"
            >
              {isFr ? "Adresse professionnelle *" : "Business address *"}
            </label>
            <input
              id="onb-address"
              data-testid="onb-address"
              required
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="14 rue des Petites Écuries, 75010 Paris"
              className="w-full px-3 py-2 border border-[#1F2440]/30 text-sm rounded-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1F2440]/10">
            <button
              type="submit"
              data-testid="onb-submit"
              disabled={saving}
              className="tango-btn-press px-6 py-2.5 bg-[#E85D3D] hover:bg-[#d14c2d] disabled:opacity-50 text-[#FAF6F0] text-sm font-medium rounded-sm transition-colors"
            >
              {saving
                ? isFr
                  ? "Enregistrement..."
                  : "Saving..."
                : isFr
                  ? "Enregistrer mon profil professionnel"
                  : "Save business profile"}
            </button>

            <span className="text-[11px] font-mono text-[#6B7290]">
              {isFr
                ? "Identité reprise automatiquement sur vos accords et proformas."
                : "Identity automatically sealed into your agreements and proformas."}
            </span>
          </div>
        </form>

        {/* Live Agreement Header Preview Card */}
        <div className="lg:col-span-5 bg-[#1F2440] text-[#FAF6F0] p-6 rounded-sm space-y-4 shadow-md lg:sticky lg:top-20">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-[#F2B880]">
              {isFr
                ? "Aperçu Contractuel (Vue Client)"
                : "Contractual Header Preview"}
            </span>
            <ShieldCheck
              className="w-4 h-4 text-[#F2B880]"
              aria-hidden="true"
            />
          </div>

          <div className="p-4 bg-white/5 border border-white/15 rounded-sm space-y-2">
            <div className="font-mono text-[11px] uppercase text-[#A8ADC4]">
              {isFr ? "Prestataire émetteur" : "Issuing Freelancer"}
            </div>
            <div className="font-editorial text-2xl text-white">
              {businessName || displayName || "Studio"}
            </div>
            <div className="text-xs text-[#FAF6F0]/85">{displayName}</div>
            <div className="text-xs font-mono tabular-nums text-[#F2B880]">
              SIRET : {siret || "—"}
            </div>
            <div className="text-xs text-[#A8ADC4]">{address || "—"}</div>
          </div>

          <div className="space-y-1.5 text-xs font-mono text-[#A8ADC4] border-t border-white/15 pt-3">
            <div className="flex justify-between">
              <span>{isFr ? "Identifiant compte :" : "Account reference:"}</span>
              <span className="text-white">
                {user.pspAccountId ?? "acct_pending"}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{isFr ? "Statut vérification :" : "Verification status:"}</span>
              <span className="text-[#F2B880]">{simulateKycStatus}</span>
            </div>
          </div>

          <Link
            href="/app/sequestres/new"
            className="tango-btn-press block text-center w-full py-2.5 bg-white/10 hover:bg-white/20 border border-white/25 text-xs font-mono uppercase tracking-wider text-white rounded-sm transition-colors"
          >
            {isFr
              ? "Créer un accord avec cette identité →"
              : "Create agreement with this identity →"}
          </Link>
        </div>
      </div>
    </div>
  );
}
