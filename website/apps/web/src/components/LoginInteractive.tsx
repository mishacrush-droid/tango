"use client";

import React, { useState } from "react";
import Link from "next/link";
import { InlineToastBanner, useToast } from "@/components/ui";

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

export function LoginInteractive({
  defaultLocale = "fr",
  opsRedirectRequested = false,
  expiredLinkError = false,
}: {
  defaultLocale?: "fr" | "en";
  opsRedirectRequested?: boolean;
  expiredLinkError?: boolean;
}) {
  const { info: toastInfo, error: toastError } = useToast();
  const isFr = defaultLocale === "fr";

  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    expiredLinkError
      ? isFr
        ? "Ce lien de connexion a expiré ou a déjà été utilisé. Demandez un nouveau lien ci-dessous."
        : "This sign-in link has expired or has already been used. Request a fresh link below."
      : null
  );
  const [submissionState, setSubmissionState] = useState<
    "IDLE" | "EMAIL_SENT" | "INVITE_REQUIRED"
  >("IDLE");

  const emailFormatOk = isValidEmail(email);
  const pilotHref = isFr ? "/pilote" : "/en/pilot";
  const sandboxHref = isFr ? "/sandbox" : "/en/sandbox";

  const handleRequestMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailTouched(true);
    if (!emailFormatOk) {
      setError(
        isFr
          ? "Veuillez saisir une adresse e-mail professionnelle valide."
          : "Please enter a valid work email address."
      );
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "magic_link",
          email: email.trim(),
          locale: defaultLocale,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        invited?: boolean;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        const msg =
          data.error ??
          (isFr
            ? "Impossible d'envoyer le lien de connexion."
            : "Unable to send sign-in link.");
        setError(msg);
        toastError(msg);
        return;
      }

      if (data.invited) {
        setSubmissionState("EMAIL_SENT");
        toastInfo(
          isFr
            ? "Lien de connexion envoyé par e-mail."
            : "Sign-in link sent to your inbox."
        );
      } else {
        setSubmissionState("INVITE_REQUIRED");
      }
    } catch {
      const msg = isFr
        ? "Erreur réseau lors de la demande de connexion."
        : "Network error while requesting sign-in link.";
      setError(msg);
      toastError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-16 sm:py-20 space-y-6">
      <div className="space-y-3">
        <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D]">
          {isFr
            ? "Accès Membres & Cohorte Pilote"
            : "Member & Pilot Cohort Sign-In"}
        </span>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#1F2440]">
          {isFr ? "Connexion à Tango" : "Sign in to Tango"}
        </h1>
        <p className="text-base text-[#1F2440]/80 leading-relaxed">
          {isFr
            ? "Authentification sécurisée sans mot de passe par lien à usage unique envoyé sur votre adresse professionnelle."
            : "Passwordless authentication via a single-use link sent directly to your work email."}
        </p>
      </div>

      {opsRedirectRequested && (
        <div
          data-testid="ops-auth-required-banner"
          className="p-4 bg-[#1F2440] text-[#FAF6F0] border border-[#1F2440] rounded-sm text-xs font-mono leading-relaxed"
        >
          <span className="text-[#F2B880] font-semibold uppercase block mb-1">
            {isFr
              ? "Authentification Équipe Tango requise"
              : "Tango Staff Authentication Required"}
          </span>
          {isFr
            ? "L'accès à la console d'opérations est strictement réservé aux comptes internes habilités."
            : "Access to the operations console is strictly restricted to authorized internal staff accounts."}
        </div>
      )}

      {error && (
        <InlineToastBanner
          data-testid="login-error-banner"
          tone="error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      <div className="bg-white border border-[#1F2440]/20 p-6 sm:p-8 rounded-sm shadow-sm space-y-6">
        {submissionState === "EMAIL_SENT" ? (
          <div
            data-testid="magic-link-sent-card"
            className="space-y-4 py-2"
          >
            <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-emerald-950/10 text-emerald-900 border border-emerald-700/30 rounded-sm text-xs font-mono uppercase">
              <span>✓</span>
              <span>
                {isFr ? "Lien envoyé" : "Sign-in link dispatched"}
              </span>
            </div>
            <h2 className="font-editorial text-2xl text-[#1F2440]">
              {isFr
                ? "Consultez votre boîte de réception"
                : "Check your email inbox"}
            </h2>
            <p className="text-sm text-[#1F2440]/80 leading-relaxed">
              {isFr ? (
                <>
                  Nous avons envoyé un lien de connexion à usage unique à{" "}
                  <strong className="font-mono text-[#1F2440]">
                    {email.trim()}
                  </strong>
                  . Ce lien est valable pendant 30 minutes.
                </>
              ) : (
                <>
                  We sent a single-use sign-in link to{" "}
                  <strong className="font-mono text-[#1F2440]">
                    {email.trim()}
                  </strong>
                  . The link expires in 30 minutes.
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmissionState("IDLE");
                setEmail("");
                setEmailTouched(false);
              }}
              className="text-xs font-mono uppercase tracking-wider text-[#6B7290] hover:text-[#1F2440] underline underline-offset-4"
            >
              {isFr
                ? "Utiliser une autre adresse e-mail"
                : "Use a different email address"}
            </button>
          </div>
        ) : submissionState === "INVITE_REQUIRED" ? (
          <div
            data-testid="invite-only-notice-card"
            className="space-y-5 py-1"
          >
            <div className="inline-flex items-center gap-2 px-2.5 py-1 bg-[#F2B880]/30 text-[#1F2440] border border-[#E85D3D]/40 rounded-sm text-xs font-mono uppercase">
              {isFr
                ? "Ouverture sur invitation · Cohorte Pilote"
                : "Invite-Only Rollout · Pilot Cohort"}
            </div>
            <div className="space-y-2">
              <h2 className="font-editorial text-2xl text-[#1F2440]">
                {isFr
                  ? "Votre adresse n'est pas encore activée dans le pilote"
                  : "This email does not have an active pilot invitation yet"}
              </h2>
              <p className="text-sm text-[#1F2440]/80 leading-relaxed">
                {isFr
                  ? "Nous ouvrons les comptes Tango Séquestre par vagues successives afin d'accompagner chaque indépendant et ses clients. Demandez votre invitation prioritaire ou explorez immédiatement l'espace Sandbox."
                  : "We onboard new studios and independent consultants in curated waves. Request priority pilot access or launch an isolated Sandbox workspace right now."}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <Link
                href={pilotHref}
                data-testid="invite-go-pilot-btn"
                className="tango-btn-press inline-flex items-center justify-center px-4 py-2.5 bg-[#E85D3D] hover:bg-[#d14e30] text-white text-xs font-mono uppercase tracking-wider rounded-sm text-center"
              >
                {isFr ? "Rejoindre le pilote →" : "Apply for the pilot →"}
              </Link>
              <Link
                href={sandboxHref}
                data-testid="invite-go-sandbox-btn"
                className="tango-btn-press inline-flex items-center justify-center px-4 py-2.5 bg-[#1F2440] hover:bg-[#2c3359] text-[#FAF6F0] text-xs font-mono uppercase tracking-wider rounded-sm text-center"
              >
                {isFr ? "Essayer le Sandbox →" : "Try the Sandbox →"}
              </Link>
            </div>

            <button
              type="button"
              onClick={() => setSubmissionState("IDLE")}
              className="text-xs font-mono uppercase tracking-wider text-[#6B7290] hover:text-[#1F2440] underline underline-offset-4"
            >
              {isFr ? "← Essayer une autre adresse" : "← Try another email"}
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleRequestMagicLink}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs font-mono uppercase tracking-wider text-[#1F2440] font-semibold"
              >
                {isFr ? "Adresse e-mail professionnelle" : "Work email address"}
              </label>
              <input
                id="login-email"
                data-testid="login-email-input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setEmailTouched(true)}
                placeholder={
                  isFr
                    ? "prenom@votre-studio.fr"
                    : "you@your-studio.com"
                }
                className={`w-full px-3.5 py-2.5 bg-[#FAF6F0] border rounded-sm text-sm text-[#1F2440] focus:outline-none focus:bg-white transition-colors ${
                  emailTouched && !emailFormatOk
                    ? "border-[#E85D3D]"
                    : "border-[#1F2440]/30 focus:border-[#1F2440]"
                }`}
              />
            </div>

            <button
              type="submit"
              data-testid="request-magic-link-btn"
              disabled={loading}
              className="tango-btn-press w-full py-3 px-4 bg-[#1F2440] hover:bg-[#E85D3D] disabled:opacity-60 text-[#FAF6F0] text-xs font-mono uppercase tracking-wider font-semibold rounded-sm transition-colors"
            >
              {loading
                ? isFr
                  ? "Envoi du lien sécurisé..."
                  : "Sending secure sign-in link..."
                : isFr
                  ? "Recevoir mon lien de connexion →"
                  : "Send sign-in link →"}
            </button>
          </form>
        )}
      </div>

      {/* Dedicated Sandbox & Pilot Callout Card */}
      <div className="bg-[#1F2440] text-[#FAF6F0] p-6 rounded-sm border border-[#1F2440] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] uppercase tracking-wider text-[#F2B880]">
            {isFr
              ? "Essai immédiat sans compte"
              : "Instant Hands-On Product Trial"}
          </span>
          <span className="px-2 py-0.5 bg-[#E85D3D] text-white font-mono text-[10px] uppercase rounded-sm">
            {isFr ? "Mode Test · 24h" : "Test Mode · 24h"}
          </span>
        </div>
        <p className="text-sm text-[#FAF6F0]/90 leading-relaxed">
          {isFr
            ? "Explorez l'expérience complète Freelance + Client Invité dans un espace Sandbox privé et isolé, pré-chargé avec des missions types."
            : "Explore the complete Freelancer + Guest Client journey in a private, isolated Sandbox workspace pre-loaded with sample agreements."}
        </p>
        <div className="flex flex-wrap items-center gap-4 pt-1">
          <Link
            href={sandboxHref}
            data-testid="login-to-sandbox-link"
            className="inline-flex items-center text-xs font-mono uppercase tracking-wider text-[#F2B880] hover:text-white underline underline-offset-4"
          >
            {isFr
              ? "Lancer le Sandbox interactif →"
              : "Open Interactive Sandbox →"}
          </Link>
          <Link
            href={pilotHref}
            className="inline-flex items-center text-xs font-mono uppercase tracking-wider text-[#A8ADC4] hover:text-white underline underline-offset-4"
          >
            {isFr
              ? "Demander une invitation pilote →"
              : "Request pilot invitation →"}
          </Link>
        </div>
      </div>
    </div>
  );
}
