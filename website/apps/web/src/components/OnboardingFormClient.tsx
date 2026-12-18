"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExternalLink, Landmark, RefreshCw, ShieldCheck } from "lucide-react";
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
    pspPayoutIbanMasked?: string | null;
    pspPayoutIbanStatus?: number | null;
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
  const [lwBusy, setLwBusy] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleLaunchLemonwayKyc = async () => {
    setLwBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/app/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start_lemonway_onboarding",
          displayName: displayName.trim() || user.displayName,
          businessName: businessName.trim() || user.businessName || "Studio Freelance",
          siret: siret.trim() || user.siret || "89241130200018",
          address: address.trim() || user.address || "Paris, France",
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        hostedOnboardingUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.hostedOnboardingUrl) {
        throw new Error(data.error ?? "Impossible d'ouvrir Lemonway Onboarding");
      }
      window.location.assign(data.hostedOnboardingUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur Lemonway";
      setError(msg);
      toast.error("Lemonway Sandbox", msg);
      setLwBusy(false);
    }
  };

  const handleSyncLemonwayKyc = async () => {
    setLwBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/app/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_lemonway_kyc" }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        kycStatus?: KycStatus;
        maskedIban?: string | null;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? "Échec de synchronisation KYC Lemonway");
      }
      if (data.kycStatus) {
        setSimulateKycStatus(data.kycStatus);
      }
      const msg = isFr
        ? `Statut Lemonway synchronisé (${data.kycStatus ?? "PENDING"}${
            data.maskedIban ? ` · ${data.maskedIban}` : ""
          }).`
        : `Lemonway KYC status synced (${data.kycStatus ?? "PENDING"}).`;
      setSavedMsg(msg);
      toast.success("Lemonway Sandbox", msg);
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erreur réseau";
      setError(msg);
      toast.error("Lemonway Sandbox", msg);
    } finally {
      setLwBusy(false);
    }
  };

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
          className="lg:col-span-7 tango-bento-card p-6 sm:p-8 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="font-mono text-xs uppercase tracking-widest text-[#FF5436] font-semibold">
                {isFr
                  ? `Complétude : ${completedCount}/4 validés`
                  : `Readiness: ${completedCount}/4 verified`}
              </span>
              <h2 className="font-editorial text-2xl mt-0.5 text-[#141833]">
                {isFr
                  ? "Coordonnées légales & Statut KYC"
                  : "Legal Details & KYC Status"}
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
                className="w-full px-3.5 py-2.5 border border-[#141833]/20 text-sm rounded-xl"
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
                className="w-full px-3.5 py-2.5 border border-[#141833]/20 text-sm rounded-xl"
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
                className="w-full px-3.5 py-2.5 border border-[#141833]/20 text-sm font-mono tabular-nums rounded-xl"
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
                className="w-full px-3.5 py-2.5 border border-[#141833]/20 text-sm bg-white rounded-xl"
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

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#141833]/10">
            <button
              type="submit"
              data-testid="onb-submit"
              disabled={saving}
              className="tango-btn-coral px-6 py-2.5 disabled:opacity-50 text-sm font-medium rounded-full"
            >
              {saving
                ? isFr
                  ? "Enregistrement..."
                  : "Saving..."
                : isFr
                  ? "Enregistrer mon profil"
                  : "Save business profile"}
            </button>

            <span className="text-[11px] font-mono text-[#5E6687]">
              {isFr
                ? "Scellé automatiquement sur vos accords."
                : "Automatically sealed into your agreements."}
            </span>
          </div>
        </form>

        {/* Live Agreement Header Preview Card */}
        <div className="lg:col-span-5 tango-aurora-card p-6 space-y-4 lg:sticky lg:top-24">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-xs uppercase tracking-widest text-[#FFB067] font-semibold">
              {isFr
                ? "Aperçu Contractuel (Vue Client)"
                : "Contractual Header Preview"}
            </span>
            <ShieldCheck
              className="w-4 h-4 text-[#FFB067]"
              aria-hidden="true"
            />
          </div>

          <div className="p-4 bg-white/[0.06] border border-white/15 rounded-2xl space-y-2">
            <div className="font-mono text-[11px] uppercase text-[#A5AED0]">
              {isFr ? "Prestataire émetteur" : "Issuing Freelancer"}
            </div>
            <div className="font-editorial text-2xl text-white">
              {businessName || displayName || "Studio"}
            </div>
            <div className="text-xs text-white/85">{displayName}</div>
            <div className="text-xs font-mono tabular-nums text-[#FFB067]">
              SIRET : {siret || "—"}
            </div>
            <div className="text-xs text-[#A5AED0]">{address || "—"}</div>
          </div>

          <div className="space-y-1.5 text-xs font-mono text-[#A5AED0] border-t border-white/15 pt-3">
            <div className="flex justify-between">
              <span>{isFr ? "Identifiant compte :" : "Account reference:"}</span>
              <span className="text-white" data-testid="onb-psp-account-id">
                {user.pspAccountId ?? "acct_pending"}
              </span>
            </div>
            <div className="flex justify-between">
              <span>{isFr ? "Statut KYC :" : "KYC status:"}</span>
              <span className="text-[#FFB067]">{simulateKycStatus}</span>
            </div>
            <div className="flex justify-between">
              <span>{isFr ? "RIB SEPA (Money-Out) :" : "Payout IBAN:"}</span>
              <span className="text-emerald-300" data-testid="onb-masked-iban">
                {user.pspPayoutIbanMasked ??
                  (isFr ? "Non rattaché" : "Not linked")}
              </span>
            </div>
          </div>

          <div
            data-testid="lemonway-onboarding-card"
            className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-400/30 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                <Landmark className="w-3.5 h-3.5" aria-hidden="true" />
                Lemonway Sandbox · CIB 16568
              </span>
              {user.pspPayoutIbanStatus === 5 && (
                <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200">
                  IBAN Statut 5 ✓
                </span>
              )}
            </div>
            <p className="text-xs text-white/80 leading-relaxed">
              {isFr
                ? "Testez le portail hébergé Lemonway Online Onboarding (vérification KYB/KYC Niveau 2 et rattachement d'un RIB SEPA de test masqué pour recevoir vos virements de libération)."
                : "Test the hosted Lemonway Online Onboarding portal (KYB/KYC Level 2 verification and masked test SEPA payout IBAN linking)."}
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={lwBusy}
                data-testid="launch-lemonway-kyc-btn"
                onClick={handleLaunchLemonwayKyc}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-full bg-[#FF5436] hover:bg-[#e4462a] disabled:opacity-50 text-white text-xs font-mono uppercase tracking-wider transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {isFr ? "Portail KYC & RIB Lemonway" : "Lemonway KYC & IBAN"}
                </span>
              </button>
              <button
                type="button"
                disabled={lwBusy}
                data-testid="sync-lemonway-kyc-btn"
                onClick={handleSyncLemonwayKyc}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-50 border border-white/20 text-white text-xs font-mono uppercase transition-colors"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${lwBusy ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>{isFr ? "Sync" : "Sync"}</span>
              </button>
            </div>
          </div>

          <Link
            href="/app/sequestres/new"
            className="tango-btn-press block text-center w-full py-2.5 bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-mono uppercase tracking-wider text-white rounded-full transition-colors"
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
