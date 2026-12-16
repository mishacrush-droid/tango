"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CopyButton, InlineToastBanner, useToast } from "@/components/ui";

const SECTOR_OPTIONS = [
  {
    value: "Design & Direction artistique",
    shortFr: "Design & DA",
    shortEn: "Design & Brand",
    fullFr: "Design & Direction artistique",
    fullEn: "Design & Creative Direction",
  },
  {
    value: "Développement & Ingénierie",
    shortFr: "Tech & Produit",
    shortEn: "Software & Eng",
    fullFr: "Développement & Ingénierie",
    fullEn: "Software & Engineering",
  },
  {
    value: "Conseil & Stratégie",
    shortFr: "Conseil B2B",
    shortEn: "Consulting",
    fullFr: "Conseil & Stratégie",
    fullEn: "Consulting & Strategy",
  },
  {
    value: "Architecture & Ingénierie culturelle",
    shortFr: "Architecture & Prod",
    shortEn: "Architecture & Prod",
    fullFr: "Architecture & Production",
    fullEn: "Architecture & Production",
  },
] as const;

const BILLING_OPTIONS = [
  {
    value: "30k€ – 50k€ / an",
    labelFr: "30 k€ – 50 k€ / an",
    labelEn: "€30k – €50k / yr",
  },
  {
    value: "50k€ – 100k€ / an",
    labelFr: "50 k€ – 100 k€ / an",
    labelEn: "€50k – €100k / yr",
  },
  {
    value: "100k€+ / an",
    labelFr: "100 k€+ / an",
    labelEn: "€100k+ / yr",
  },
] as const;

const PROJECT_TEMPLATES = [
  {
    labelFr: "Identité & Charte · 6 000 € (50/50)",
    labelEn: "Brand Identity · €6,000 (50/50)",
    textFr:
      "Refonte d'identité visuelle et charte digitale à 6 000 € HT en 2 jalons (50 % démarrage / 50 % livraison des sources).",
    textEn:
      "€6,000 brand identity and digital guidelines across 2 milestones (50% kickoff / 50% source handover).",
  },
  {
    labelFr: "Produit & Design · 12 000 € (30/40/30)",
    labelEn: "Product & Web · €12,000 (30/40/30)",
    textFr:
      "Conception produit et design system Figma à 12 000 € HT avec acompte de 30 % (3 600 €) et 3 jalons vérifiables.",
    textEn:
      "€12,000 product design & Figma design system with 30% acompte (€3,600) across 3 verifiable milestones.",
  },
  {
    labelFr: "Développement Full-Stack · 24 000 €",
    labelEn: "Full-Stack Build · €24,000",
    textFr:
      "Développement d'application web B2B sur mesure à 24 000 € HT structuré en 3 lots techniques avec recette binaire.",
    textEn:
      "€24,000 custom B2B web build structured into 3 engineering milestones with binary acceptance criteria.",
  },
] as const;

function isValidEmailFormat(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function PilotSignupForm({
  locale = "fr",
  defaultSource = "public-site",
}: {
  locale?: "fr" | "en";
  defaultSource?: string;
}) {
  const isFr = locale === "fr";
  const { success: toastSuccess, error: toastError } = useToast();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [activitySector, setActivitySector] = useState<string>(
    "Design & Direction artistique"
  );
  const [annualBillingBand, setAnnualBillingBand] =
    useState<string>("50k€ – 100k€ / an");
  const [intendedProjectSummary, setIntendedProjectSummary] = useState("");
  const [acquisitionSource, setAcquisitionSource] = useState(defaultSource);
  const [consentGiven, setConsentGiven] = useState(false);

  const [touched, setTouched] = useState<{
    fullName?: boolean;
    email?: boolean;
    project?: boolean;
    consent?: boolean;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signupId, setSignupId] = useState<string | null>(null);

  const nameValid = fullName.trim().length >= 2;
  const emailValid = isValidEmailFormat(email);
  const projectValid = intendedProjectSummary.trim().length >= 5;

  const step1Done = nameValid && emailValid;
  const step2Done = Boolean(activitySector && annualBillingBand);
  const step3Done = projectValid && consentGiven;
  const completedStepsCount =
    (step1Done ? 1 : 0) + (step2Done ? 1 : 0) + (step3Done ? 1 : 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({
      fullName: true,
      email: true,
      project: true,
      consent: true,
    });

    if (!nameValid) {
      setError(
        isFr
          ? "Veuillez indiquer votre nom complet (au moins 2 caractères)."
          : "Please enter your full name (at least 2 characters)."
      );
      return;
    }
    if (!emailValid) {
      setError(
        isFr
          ? "Veuillez saisir une adresse e-mail professionnelle valide."
          : "Please enter a valid work email address."
      );
      return;
    }
    if (!projectValid) {
      setError(
        isFr
          ? "Décrivez brièvement le projet client direct envisagé (min. 5 caractères)."
          : "Briefly describe your intended direct-client project (min. 5 characters)."
      );
      return;
    }
    if (!consentGiven) {
      setError(
        isFr
          ? "Veuillez cocher le consentement RGPD pour enregistrer votre candidature pilote."
          : "Please check the GDPR consent box to submit your pilot application."
      );
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/pilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          activitySector,
          annualBillingBand,
          intendedProjectSummary: intendedProjectSummary.trim(),
          consentGiven,
          acquisitionSource,
          locale,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        signupId?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        const msg =
          data.error ??
          (isFr
            ? "Erreur lors de l'inscription au pilote"
            : "Could not submit pilot application");
        setError(msg);
        toastError(msg);
      } else {
        const id = data.signupId ?? "ok";
        setSignupId(id);
        toastSuccess(
          isFr
            ? "Candidature pilote enregistrée avec succès."
            : "Pilot application recorded."
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error";
      setError(msg);
      toastError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (signupId) {
    return (
      <div
        data-testid="pilot-signup-success"
        role="status"
        className="bg-[#1F2440] text-[#FAF6F0] p-7 sm:p-10 border border-[#F2B880]/40 rounded-sm shadow-sm space-y-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#6B7290]/40 pb-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-emerald-950/60 border border-emerald-500/40 text-emerald-300 text-xs font-mono uppercase tracking-widest rounded-sm">
              <span>✓</span>
              <span>
                {isFr
                  ? "Candidature Pilote Enregistrée"
                  : "Pilot Application Recorded"}
              </span>
            </div>
            <h3 className="font-editorial text-3xl text-white">
              {isFr
                ? `Merci ${fullName.trim() || ""}. Votre dossier pilote est enregistré.`
                : `Thank you${fullName.trim() ? `, ${fullName.trim()}` : ""}. Your pilot application is on file.`}
            </h3>
          </div>

          <div className="bg-[#FAF6F0]/5 border border-[#6B7290]/40 p-3 rounded-sm flex items-center gap-3">
            <div>
              <span className="block text-[10px] font-mono uppercase text-[#A8ADC4]">
                {isFr ? "Référence dossier" : "Application ID"}
              </span>
              <span className="font-mono tabular-nums text-xs text-[#F2B880] font-semibold">
                {signupId}
              </span>
            </div>
            <CopyButton
              value={signupId}
              locale={locale}
              size="xs"
              variant="subtle"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 bg-[#FAF6F0]/5 border border-[#6B7290]/30 rounded-sm space-y-1">
            <span className="font-mono text-[#F2B880] uppercase">
              {isFr ? "01 · Revue fondateurs" : "01 · Founder review"}
            </span>
            <p className="text-[#A8ADC4] leading-relaxed">
              {isFr
                ? `Profil enregistré (${activitySector} · ${annualBillingBand}) pour l'intégration à notre prochaine vague pilote.`
                : `Profile recorded (${activitySector} · ${annualBillingBand}) for our upcoming pilot onboarding wave.`}
            </p>
          </div>
          <div className="p-4 bg-[#FAF6F0]/5 border border-[#6B7290]/30 rounded-sm space-y-1">
            <span className="font-mono text-[#F2B880] uppercase">
              {isFr ? "02 · Zéro démarchage" : "02 · Zero spam"}
            </span>
            <p className="text-[#A8ADC4] leading-relaxed">
              {isFr
                ? "Vos informations servent exclusivement à la sélection de la cohorte pilote conformément au RGPD."
                : "Your details are processed strictly for pilot cohort evaluation under GDPR."}
            </p>
          </div>
          <div className="p-4 bg-[#FAF6F0]/5 border border-[#6B7290]/30 rounded-sm space-y-1">
            <span className="font-mono text-[#F2B880] uppercase">
              {isFr ? "03 · Sandbox Interactif" : "03 · Interactive Sandbox"}
            </span>
            <p className="text-[#A8ADC4] leading-relaxed">
              {isFr
                ? "Testez dès maintenant la création d'accord, le portail client invité et le grand livre en Mode Test."
                : "Explore agreement creation, guest client links, and the double-entry ledger in Test Mode right now."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href={isFr ? "/sandbox" : "/en/sandbox"}
            className="px-5 py-2.5 bg-[#E85D3D] hover:bg-[#d14c2d] text-[#FAF6F0] text-sm font-medium rounded-sm transition-colors"
          >
            {isFr
              ? "Lancer le Sandbox interactif →"
              : "Launch Interactive Sandbox →"}
          </Link>
          <Link
            href={isFr ? "/tarifs" : "/en/pricing"}
            className="px-5 py-2.5 border border-[#6B7290] hover:border-white text-[#FAF6F0] text-sm font-medium rounded-sm transition-colors"
          >
            {isFr ? "Simuler les frais sur ma mission" : "Simulate mission fees"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      data-testid="pilot-signup-form"
      className="bg-white border border-[#1F2440]/20 p-6 sm:p-8 lg:p-10 rounded-sm shadow-sm space-y-6"
    >
      {/* Header + 3-Step Readiness Bar */}
      <div className="border-b border-[#1F2440]/15 pb-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
              {isFr
                ? "Cohorte Pilote France & Europe · Accès Prioritaire"
                : "France & EU Pilot Cohort · Priority Onboarding"}
            </span>
            <h3 className="font-editorial text-2xl sm:text-3xl text-[#1F2440] mt-1">
              {isFr
                ? "Postuler au programme pilote Tango Séquestre"
                : "Apply to the Tango Séquestre Pilot"}
            </h3>
          </div>
          <span className="px-2.5 py-1 bg-[#FAF6F0] border border-[#1F2440]/20 text-[11px] font-mono tabular-nums text-[#1F2440] rounded-sm">
            {isFr
              ? `Progression : ${completedStepsCount}/3 étapes`
              : `Readiness: ${completedStepsCount}/3 steps`}
          </span>
        </div>

        {/* Visual Step Indicators */}
        <div className="grid grid-cols-3 gap-2 text-xs font-mono">
          {[
            {
              done: step1Done,
              labelFr: "1. Identité & Contact",
              labelEn: "1. Identity & Email",
            },
            {
              done: step2Done,
              labelFr: "2. Métier & Volume",
              labelEn: "2. Craft & Volume",
            },
            {
              done: step3Done,
              labelFr: "3. Mission & RGPD",
              labelEn: "3. Project & GDPR",
            },
          ].map((s) => (
            <div
              key={s.labelEn}
              className={`px-3 py-2 rounded-sm border flex items-center justify-between gap-2 transition-colors ${
                s.done
                  ? "bg-emerald-950/5 border-emerald-700/30 text-emerald-900"
                  : "bg-[#FAF6F0] border-[#1F2440]/15 text-[#6B7290]"
              }`}
            >
              <span className="truncate">{isFr ? s.labelFr : s.labelEn}</span>
              <span className="font-bold">{s.done ? "✓" : "·"}</span>
            </div>
          ))}
        </div>
      </div>

      {error && (
        <InlineToastBanner
          tone="error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Step 1: Identity & Work Email */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="pilot-fullname"
              className="block text-xs font-mono uppercase text-[#1F2440] font-semibold"
            >
              {isFr ? "Nom complet *" : "Full name *"}
            </label>
            {nameValid && (
              <span className="text-[11px] font-mono text-emerald-700">✓</span>
            )}
          </div>
          <input
            id="pilot-fullname"
            name="fullName"
            data-testid="pilot-fullname"
            required
            type="text"
            value={fullName}
            onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
            onChange={(e) => {
              setFullName(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Claire Moreau"
            className={`w-full px-3.5 py-2.5 border text-sm rounded-sm bg-white transition-colors ${
              touched.fullName && !nameValid
                ? "border-[#E85D3D] bg-[#E85D3D]/5"
                : "border-[#1F2440]/30 focus:border-[#1F2440]"
            }`}
          />
          {touched.fullName && !nameValid && (
            <p className="mt-1 text-[11px] font-mono text-[#9e2a10]">
              {isFr ? "Minimum 2 caractères requis." : "At least 2 characters required."}
            </p>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label
              htmlFor="pilot-email"
              className="block text-xs font-mono uppercase text-[#1F2440] font-semibold"
            >
              {isFr ? "E-mail professionnel *" : "Work email *"}
            </label>
            {emailValid && (
              <span className="text-[11px] font-mono text-emerald-700">✓</span>
            )}
          </div>
          <input
            id="pilot-email"
            name="email"
            data-testid="pilot-email"
            required
            type="email"
            value={email}
            onBlur={() => setTouched((t) => ({ ...t, email: true }))}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError(null);
            }}
            placeholder="claire@studio-moreau.fr"
            className={`w-full px-3.5 py-2.5 border text-sm rounded-sm bg-white transition-colors ${
              touched.email && !emailValid
                ? "border-[#E85D3D] bg-[#E85D3D]/5"
                : "border-[#1F2440]/30 focus:border-[#1F2440]"
            }`}
          />
          {touched.email && !emailValid && (
            <p className="mt-1 text-[11px] font-mono text-[#9e2a10]">
              {isFr
                ? "Format attendu : nom@domaine.fr"
                : "Expected format: name@studio.com"}
            </p>
          )}
        </div>
      </div>

      {/* Step 2: Interactive Role & Volume Pills + Accessible Selects */}
      <div className="bg-[#FAF6F0] border border-[#1F2440]/15 p-4 sm:p-5 rounded-sm space-y-4">
        <div className="space-y-2">
          <span className="block text-xs font-mono uppercase text-[#1F2440] font-semibold">
            {isFr
              ? "Spécialité indépendante / Studio"
              : "Independent specialty / Studio"}
          </span>
          <div className="flex flex-wrap gap-2">
            {SECTOR_OPTIONS.map((opt) => {
              const active = activitySector === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setActivitySector(opt.value)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-sm border transition-colors ${
                    active
                      ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440]"
                      : "bg-white text-[#1F2440] border-[#1F2440]/20 hover:border-[#1F2440]"
                  }`}
                >
                  {isFr ? opt.shortFr : opt.shortEn}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-mono uppercase text-[#1F2440] font-semibold">
            {isFr
              ? "Volume annuel facturé en direct"
              : "Annual direct-client billing volume"}
          </span>
          <div className="grid grid-cols-3 gap-2">
            {BILLING_OPTIONS.map((opt) => {
              const active = annualBillingBand === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setAnnualBillingBand(opt.value)}
                  className={`px-3 py-2 text-xs font-mono tabular-nums rounded-sm border transition-colors ${
                    active
                      ? "bg-[#1F2440] text-[#FAF6F0] border-[#1F2440]"
                      : "bg-white text-[#1F2440] border-[#1F2440]/20 hover:border-[#1F2440]"
                  }`}
                >
                  {isFr ? opt.labelFr : opt.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Preserved select controls for keyboard, assistive tech & E2E */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#1F2440]/10">
          <div>
            <label
              htmlFor="pilot-sector"
              className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1"
            >
              {isFr ? "Secteur d'activité" : "Activity sector"}
            </label>
            <select
              id="pilot-sector"
              name="activitySector"
              data-testid="pilot-sector"
              value={activitySector}
              onChange={(e) => setActivitySector(e.target.value)}
              className="w-full px-3 py-2 border border-[#1F2440]/25 text-xs bg-white rounded-sm"
            >
              {SECTOR_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isFr ? opt.fullFr : opt.fullEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="pilot-billing"
              className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1"
            >
              {isFr ? "Chiffre d'affaires annuel" : "Annual billing"}
            </label>
            <select
              id="pilot-billing"
              name="annualBillingBand"
              data-testid="pilot-billing"
              value={annualBillingBand}
              onChange={(e) => setAnnualBillingBand(e.target.value)}
              className="w-full px-3 py-2 border border-[#1F2440]/25 text-xs font-mono tabular-nums bg-white rounded-sm"
            >
              {BILLING_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isFr ? opt.labelFr : opt.labelEn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="pilot-source"
              className="block text-[11px] font-mono uppercase text-[#6B7290] mb-1"
            >
              {isFr ? "Origine" : "Acquisition source"}
            </label>
            <select
              id="pilot-source"
              name="acquisitionSource"
              data-testid="pilot-source"
              value={acquisitionSource}
              onChange={(e) => setAcquisitionSource(e.target.value)}
              className="w-full px-3 py-2 border border-[#1F2440]/25 text-xs bg-white rounded-sm"
            >
              <option value="public-site">
                {isFr ? "Recherche / Site web" : "Search / Website"}
              </option>
              <option value="homepage">
                {isFr ? "Page d'accueil Tango" : "Tango Homepage"}
              </option>
              <option value="pilot-page">
                {isFr ? "Page Programme Pilote" : "Pilot Program Page"}
              </option>
              <option value="founder-interview">
                {isFr ? "Entretien fondateur" : "Founder interview"}
              </option>
              <option value="freelance-referral">
                {isFr ? "Recommandation d'un pair" : "Peer referral"}
              </option>
            </select>
          </div>
        </div>
      </div>

      {/* Step 3: Project Summary + 1-Click Inspiration Chips */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="pilot-project"
            className="block text-xs font-mono uppercase text-[#1F2440] font-semibold"
          >
            {isFr
              ? "Projet client direct envisagé pour le pilote *"
              : "Intended direct-client project for pilot *"}
          </label>
          <span className="text-[11px] font-mono tabular-nums text-[#6B7290]">
            {projectValid
              ? isFr
                ? "✓ Description prête"
                : "✓ Summary ready"
              : isFr
                ? "Exemples rapides ci-dessous"
                : "Quick examples below"}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PROJECT_TEMPLATES.map((tpl) => (
            <button
              key={tpl.labelEn}
              type="button"
              onClick={() => {
                setIntendedProjectSummary(isFr ? tpl.textFr : tpl.textEn);
                if (error) setError(null);
              }}
              className="px-2.5 py-1 text-[11px] font-mono bg-[#FAF6F0] hover:bg-[#E0D7C9]/60 border border-[#1F2440]/20 text-[#1F2440] rounded-sm transition-colors"
            >
              + {isFr ? tpl.labelFr : tpl.labelEn}
            </button>
          ))}
        </div>

        <textarea
          id="pilot-project"
          name="intendedProjectSummary"
          data-testid="pilot-project"
          required
          rows={3}
          value={intendedProjectSummary}
          onBlur={() => setTouched((t) => ({ ...t, project: true }))}
          onChange={(e) => {
            setIntendedProjectSummary(e.target.value);
            if (error) setError(null);
          }}
          placeholder={
            isFr
              ? "Ex. Refonte d'identité visuelle à 12 000 € avec acompte de 30 % et 3 jalons..."
              : "E.g. €12,000 brand identity redesign with 30% acompte across 3 milestones..."
          }
          className={`w-full px-3.5 py-2.5 border text-sm rounded-sm bg-white transition-colors ${
            touched.project && !projectValid
              ? "border-[#E85D3D] bg-[#E85D3D]/5"
              : "border-[#1F2440]/30 focus:border-[#1F2440]"
          }`}
        />
      </div>

      {/* Explicit GDPR Consent */}
      <label className="flex items-start gap-3 p-3.5 bg-[#FAF6F0] border border-[#1F2440]/15 rounded-sm text-xs text-[#1F2440] cursor-pointer hover:border-[#1F2440]/35 transition-colors">
        <input
          type="checkbox"
          name="consentGiven"
          data-testid="pilot-consent"
          checked={consentGiven}
          onChange={(e) => {
            setConsentGiven(e.target.checked);
            if (error) setError(null);
          }}
          className="mt-0.5 h-4 w-4 accent-[#1F2440]"
        />
        <span className="leading-relaxed">
          {isFr ? (
            <>
              J&apos;accepte que Tango traite ces informations uniquement pour
              évaluer ma candidature à la cohorte pilote conformément à la{" "}
              <Link
                href="/confidentialite"
                className="underline underline-offset-2 font-medium hover:text-[#E85D3D]"
              >
                politique de confidentialité
              </Link>
              . Aucun prélèvement ni ouverture de compte bancaire n&apos;est
              déclenché par ce formulaire.
            </>
          ) : (
            <>
              I agree that Tango may process this information solely to evaluate
              my pilot cohort application in accordance with the{" "}
              <Link
                href="/en/privacy"
                className="underline underline-offset-2 font-medium hover:text-[#E85D3D]"
              >
                privacy policy
              </Link>
              . Submitting this form triggers zero billing or live account
              creation.
            </>
          )}
        </span>
      </label>

      <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <button
          type="submit"
          data-testid="pilot-submit-btn"
          disabled={submitting}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 bg-[#E85D3D] hover:bg-[#d14c2d] disabled:opacity-60 text-[#FAF6F0] text-sm font-medium rounded-sm transition-colors"
        >
          {submitting && (
            <span
              className="inline-block w-3.5 h-3.5 border-2 border-[#FAF6F0]/40 border-t-[#FAF6F0] rounded-full animate-spin"
              aria-hidden="true"
            />
          )}
          <span>
            {submitting
              ? isFr
                ? "Enregistrement de la candidature..."
                : "Recording application..."
              : isFr
                ? "Valider ma demande d'accès pilote →"
                : "Submit pilot application →"}
          </span>
        </button>

        <Link
          href={isFr ? "/sandbox" : "/en/sandbox"}
          className="text-[11px] font-mono text-[#6B7290] hover:text-[#1F2440] underline underline-offset-4"
        >
          {isFr
            ? "Essai immédiat sans attente dans le Sandbox →"
            : "Try Tango immediately in the Sandbox →"}
        </Link>
      </div>
    </form>
  );
}
