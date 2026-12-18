"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { CopyButton, InlineToastBanner, motion, useToast } from "@/components/ui";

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
    shortFr: "Architecture",
    shortEn: "Architecture",
    fullFr: "Architecture & Production",
    fullEn: "Architecture & Production",
  },
] as const;

const BILLING_OPTIONS = [
  {
    value: "30k€ – 50k€ / an",
    labelFr: "30–50 k€",
    labelEn: "€30k–50k",
  },
  {
    value: "50k€ – 100k€ / an",
    labelFr: "50–100 k€",
    labelEn: "€50k–100k",
  },
  {
    value: "100k€+ / an",
    labelFr: "100 k€+",
    labelEn: "€100k+",
  },
] as const;

const PROJECT_TEMPLATES = [
  {
    labelFr: "Identité · 6 000 € (50/50)",
    labelEn: "Brand · €6,000 (50/50)",
    textFr: "Identité visuelle 6 000 € HT en 2 jalons (50 % ouverture / 50 % sources).",
    textEn: "€6,000 brand identity across 2 milestones (50% kickoff / 50% sources).",
  },
  {
    labelFr: "Produit · 12 000 € (30/40/30)",
    labelEn: "Product · €12,000 (30/40/30)",
    textFr: "Design system Figma 12 000 € HT avec acompte 30 % (3 600 €) et 3 jalons.",
    textEn: "€12,000 Figma design system with 30% acompte (€3,600) and 3 milestones.",
  },
  {
    labelFr: "Dev Web · 24 000 €",
    labelEn: "Web Build · €24,000",
    textFr: "Application B2B 24 000 € HT découpée en 3 jalons techniques vérifiables.",
    textEn: "€24,000 B2B web app structured across 3 verifiable engineering milestones.",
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

  const completedStepsCount =
    (nameValid && emailValid ? 1 : 0) +
    (activitySector && annualBillingBand ? 1 : 0) +
    (projectValid && consentGiven ? 1 : 0);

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
          ? "Veuillez indiquer votre nom complet."
          : "Please enter your full name."
      );
      return;
    }
    if (!emailValid) {
      setError(
        isFr
          ? "Veuillez saisir une adresse e-mail valide."
          : "Please enter a valid work email."
      );
      return;
    }
    if (!projectValid) {
      setError(
        isFr
          ? "Décrivez brièvement votre prochain projet."
          : "Briefly describe your upcoming project."
      );
      return;
    }
    if (!consentGiven) {
      setError(
        isFr
          ? "Veuillez cocher le consentement RGPD."
          : "Please check the GDPR consent box."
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
          (isFr ? "Erreur lors de l'inscription" : "Submission failed");
        setError(msg);
        toastError(msg);
      } else {
        setSignupId(data.signupId ?? "ok");
        toastSuccess(
          isFr
            ? "Candidature pilote enregistrée !"
            : "Pilot application recorded!"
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
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        data-testid="pilot-signup-success"
        role="status"
        className="tango-aurora-card p-7 sm:p-10 space-y-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/12 pb-5">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 text-[#6EE7B7] text-xs font-mono uppercase">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isFr ? "Candidature enregistrée" : "Application recorded"}
            </span>
            <h3 className="font-editorial text-3xl text-white">
              {isFr
                ? `Bienvenue dans la file pilote, ${fullName.trim()} !`
                : `You're on the pilot list, ${fullName.trim()}!`}
            </h3>
          </div>

          <div className="p-3 rounded-2xl bg-white/[0.07] border border-white/12 flex items-center gap-3">
            <div>
              <span className="block text-[10px] font-mono uppercase text-[#A5AED0]">
                ID
              </span>
              <span className="font-mono text-xs text-[#FFB067] font-semibold">
                {signupId}
              </span>
            </div>
            <CopyButton
              value={signupId}
              locale={locale}
              size="xs"
              variant="navy"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={isFr ? "/sandbox" : "/en/sandbox"}
            className="tango-btn-press tango-btn-coral inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold !rounded-full"
          >
            <span>
              {isFr ? "Essayer le Sandbox maintenant" : "Launch Sandbox now"}
            </span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href={isFr ? "/tarifs" : "/en/pricing"}
            className="px-5 py-2.5 rounded-full border border-white/20 hover:bg-white/10 text-white text-sm font-medium transition-colors"
          >
            {isFr ? "Simuler mes frais" : "Simulate fees"}
          </Link>
        </div>
      </motion.div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      data-testid="pilot-signup-form"
      className="tango-bento-card p-6 sm:p-8 lg:p-10 space-y-6"
    >
      {/* Header + Animated Readiness Bar */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#FF5436]">
              <Sparkles className="w-3.5 h-3.5" />
              {isFr ? "Accès Pilote · 30 secondes" : "Pilot Access · 30 seconds"}
            </span>
            <h3 className="font-editorial text-2xl sm:text-3xl text-[#141833] mt-0.5">
              {isFr
                ? "Réserver ma place dans la cohorte pilote"
                : "Reserve my spot in the pilot cohort"}
            </h3>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#635BFF]/10 text-[#4338CA] text-xs font-mono font-semibold">
            {completedStepsCount}/3
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-[#141833]/[0.07] overflow-hidden">
          <motion.div
            animate={{ width: `${Math.max(12, (completedStepsCount / 3) * 100)}%` }}
            transition={{ type: "spring", stiffness: 280, damping: 28 }}
            className="h-full rounded-full bg-gradient-to-r from-[#FF5436] via-[#635BFF] to-[#10B981]"
          />
        </div>
      </div>

      {error && (
        <InlineToastBanner
          tone="error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      {/* Name & Email */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor="pilot-fullname"
            className="block text-xs font-mono uppercase text-[#141833] font-semibold mb-1.5"
          >
            {isFr ? "Nom complet *" : "Full name *"}
          </label>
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
            className={`w-full px-3.5 py-2.5 border text-sm bg-white ${
              touched.fullName && !nameValid
                ? "border-[#FF5436]"
                : "border-[#141833]/15"
            }`}
          />
        </div>

        <div>
          <label
            htmlFor="pilot-email"
            className="block text-xs font-mono uppercase text-[#141833] font-semibold mb-1.5"
          >
            {isFr ? "E-mail pro *" : "Work email *"}
          </label>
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
            className={`w-full px-3.5 py-2.5 border text-sm bg-white ${
              touched.email && !emailValid
                ? "border-[#FF5436]"
                : "border-[#141833]/15"
            }`}
          />
        </div>
      </div>

      {/* Tactile Specialty & Volume Pills */}
      <div className="tango-surface-warm p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {SECTOR_OPTIONS.map((opt) => {
              const active = activitySector === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setActivitySector(opt.value)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-full border transition-all ${
                    active
                      ? "bg-[#141833] text-[#FFFDF9] border-[#141833]"
                      : "bg-white text-[#141833] border-[#141833]/15 hover:border-[#635BFF]/45"
                  }`}
                >
                  {isFr ? opt.shortFr : opt.shortEn}
                </button>
              );
            })}
          </div>

          <div className="flex gap-1.5">
            {BILLING_OPTIONS.map((opt) => {
              const active = annualBillingBand === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setAnnualBillingBand(opt.value)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-full border transition-all ${
                    active
                      ? "bg-[#635BFF] text-white border-[#635BFF]"
                      : "bg-white text-[#141833] border-[#141833]/15"
                  }`}
                >
                  {isFr ? opt.labelFr : opt.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Screen-reader / E2E accessible selects */}
        <div className="sr-only">
          <select
            id="pilot-sector"
            name="activitySector"
            data-testid="pilot-sector"
            aria-label="Activity sector"
            value={activitySector}
            onChange={(e) => setActivitySector(e.target.value)}
          >
            {SECTOR_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {isFr ? opt.fullFr : opt.fullEn}
              </option>
            ))}
          </select>
          <select
            id="pilot-billing"
            name="annualBillingBand"
            data-testid="pilot-billing"
            aria-label="Annual billing"
            value={annualBillingBand}
            onChange={(e) => setAnnualBillingBand(e.target.value)}
          >
            {BILLING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {isFr ? opt.labelFr : opt.labelEn}
              </option>
            ))}
          </select>
          <select
            id="pilot-source"
            name="acquisitionSource"
            data-testid="pilot-source"
            aria-label="Source"
            value={acquisitionSource}
            onChange={(e) => setAcquisitionSource(e.target.value)}
          >
            <option value="public-site">Website</option>
            <option value="homepage">Homepage</option>
            <option value="pilot-page">Pilot Page</option>
          </select>
        </div>
      </div>

      {/* Project Summary + 1-Click Chips */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="pilot-project"
            className="text-xs font-mono uppercase text-[#141833] font-semibold"
          >
            {isFr ? "Prochaine mission à sécuriser *" : "Next project to secure *"}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PROJECT_TEMPLATES.map((tpl) => (
              <button
                key={tpl.labelEn}
                type="button"
                onClick={() => {
                  setIntendedProjectSummary(isFr ? tpl.textFr : tpl.textEn);
                  if (error) setError(null);
                }}
                className="px-2.5 py-1 text-[11px] font-mono bg-[#141833]/[0.05] hover:bg-[#635BFF]/12 text-[#141833] rounded-full transition-colors"
              >
                + {isFr ? tpl.labelFr : tpl.labelEn}
              </button>
            ))}
          </div>
        </div>

        <textarea
          id="pilot-project"
          name="intendedProjectSummary"
          data-testid="pilot-project"
          required
          rows={2}
          value={intendedProjectSummary}
          onBlur={() => setTouched((t) => ({ ...t, project: true }))}
          onChange={(e) => {
            setIntendedProjectSummary(e.target.value);
            if (error) setError(null);
          }}
          placeholder={
            isFr
              ? "Ex. Identité visuelle 12 000 € avec acompte 30 % en 3 jalons..."
              : "E.g. €12,000 brand redesign with 30% acompte across 3 milestones..."
          }
          className={`w-full px-3.5 py-2.5 border text-sm bg-white ${
            touched.project && !projectValid
              ? "border-[#FF5436]"
              : "border-[#141833]/15"
          }`}
        />
      </div>

      {/* Concise GDPR Consent */}
      <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#141833]/[0.03] border border-[#141833]/10 text-xs text-[#141833] cursor-pointer hover:border-[#635BFF]/35">
        <input
          type="checkbox"
          name="consentGiven"
          data-testid="pilot-consent"
          checked={consentGiven}
          onChange={(e) => {
            setConsentGiven(e.target.checked);
            if (error) setError(null);
          }}
          className="mt-0.5 h-4 w-4 accent-[#635BFF]"
        />
        <span>
          {isFr ? (
            <>
              J&apos;accepte le traitement de ma candidature pilote (zéro facturation) selon la{" "}
              <Link
                href="/confidentialite"
                className="underline font-medium text-[#635BFF]"
              >
                politique RGPD
              </Link>
              .
            </>
          ) : (
            <>
              I consent to pilot evaluation processing (zero billing) under the{" "}
              <Link
                href="/en/privacy"
                className="underline font-medium text-[#635BFF]"
              >
                privacy policy
              </Link>
              .
            </>
          )}
        </span>
      </label>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="submit"
          data-testid="pilot-submit-btn"
          disabled={submitting}
          className="tango-btn-press tango-btn-coral w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 disabled:opacity-60 text-sm font-semibold !rounded-full"
        >
          <span>
            {submitting
              ? isFr
                ? "Enregistrement..."
                : "Submitting..."
              : isFr
                ? "Demander mon accès pilote"
                : "Request pilot access"}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <Link
          href={isFr ? "/sandbox" : "/en/sandbox"}
          className="text-xs font-mono text-[#635BFF] hover:underline"
        >
          {isFr ? "Ou tester le Sandbox en 1 clic →" : "Or try Sandbox in 1 click →"}
        </Link>
      </div>
    </form>
  );
}
