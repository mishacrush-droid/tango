"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Mail, Shield, Sparkles } from "lucide-react";
import { InlineToastBanner, motion, useToast } from "@/components/ui";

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
        ? "Ce lien a expiré ou a déjà été utilisé. Demandez un nouveau lien."
        : "This sign-in link has expired. Request a fresh link below."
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
          ? "Veuillez saisir une adresse e-mail valide."
          : "Please enter a valid work email."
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
          (isFr ? "Impossible d'envoyer le lien." : "Unable to send link.");
        setError(msg);
        toastError(msg);
        return;
      }

      if (data.invited) {
        setSubmissionState("EMAIL_SENT");
        toastInfo(
          isFr ? "Lien envoyé par e-mail." : "Sign-in link sent to your inbox."
        );
      } else {
        setSubmissionState("INVITE_REQUIRED");
      }
    } catch {
      const msg = isFr ? "Erreur réseau." : "Network error.";
      setError(msg);
      toastError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-6">
      <div className="text-center space-y-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#635BFF]/12 text-[#4338CA] font-mono text-xs font-semibold uppercase">
          <Mail className="w-3.5 h-3.5" />
          {isFr ? "Lien Magique Sans Mot de Passe" : "Passwordless Magic Link"}
        </span>
        <h1 className="font-editorial text-4xl sm:text-5xl text-[#141833]">
          {isFr ? "Connexion à Tango" : "Sign in to Tango"}
        </h1>
      </div>

      {opsRedirectRequested && (
        <div
          data-testid="ops-auth-required-banner"
          className="p-4 rounded-2xl tango-aurora-card text-xs font-mono flex items-start gap-3"
        >
          <Shield className="w-4 h-4 text-[#FFB067] shrink-0 mt-0.5" />
          <div>
            <span className="text-[#FFB067] font-semibold uppercase block">
              {isFr ? "Accès Équipe Tango requis" : "Tango Staff Auth Required"}
            </span>
            <span className="text-[#C3CAE8]">
              {isFr
                ? "Console réservée aux opérateurs habilités."
                : "Restricted to authorized operations staff."}
            </span>
          </div>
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

      <div className="tango-bento-card p-6 sm:p-8 space-y-5">
        {submissionState === "EMAIL_SENT" ? (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            data-testid="magic-link-sent-card"
            className="space-y-4 text-center py-2"
          >
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10B981]/15 text-[#065F46] text-xs font-mono font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isFr ? "Lien envoyé" : "Link sent"}
            </span>
            <h2 className="font-editorial text-2xl text-[#141833]">
              {isFr ? "Vérifiez votre boîte mail" : "Check your inbox"}
            </h2>
            <p className="text-sm text-[#5E6687]">
              {isFr ? "Lien valable 30 min envoyé à " : "30-min link sent to "}
              <strong className="font-mono text-[#141833]">{email.trim()}</strong>
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmissionState("IDLE");
                setEmail("");
                setEmailTouched(false);
              }}
              className="text-xs font-mono text-[#635BFF] hover:underline"
            >
              {isFr ? "Changer d'adresse" : "Use another email"}
            </button>
          </motion.div>
        ) : submissionState === "INVITE_REQUIRED" ? (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            data-testid="invite-only-notice-card"
            className="space-y-4"
          >
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FF9F5A]/25 text-[#9A3412] text-xs font-mono font-semibold">
              {isFr ? "Accès sur invitation pilote" : "Pilot Invite Required"}
            </span>
            <h2 className="font-editorial text-2xl text-[#141833]">
              {isFr
                ? "Cette adresse n'est pas encore activée"
                : "This email isn't in an active wave yet"}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link
                href={pilotHref}
                data-testid="invite-go-pilot-btn"
                className="tango-btn-press tango-btn-coral inline-flex items-center justify-center px-4 py-2.5 text-xs font-semibold !rounded-full"
              >
                {isFr ? "Rejoindre le pilote →" : "Join the pilot →"}
              </Link>
              <Link
                href={sandboxHref}
                data-testid="invite-go-sandbox-btn"
                className="tango-btn-press inline-flex items-center justify-center px-4 py-2.5 bg-[#141833] text-white text-xs font-semibold rounded-full"
              >
                {isFr ? "Tester le Sandbox →" : "Try the Sandbox →"}
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setSubmissionState("IDLE")}
              className="text-xs font-mono text-[#5E6687] hover:text-[#141833]"
            >
              ← {isFr ? "Autre adresse" : "Try another email"}
            </button>
          </motion.div>
        ) : (
          <form
            onSubmit={handleRequestMagicLink}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs font-mono uppercase tracking-wider text-[#141833] font-semibold"
              >
                {isFr ? "E-mail professionnel" : "Work email"}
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
                placeholder={isFr ? "prenom@studio.fr" : "you@studio.com"}
                className={`w-full px-4 py-3 bg-[#FFFDF9] border text-sm text-[#141833] ${
                  emailTouched && !emailFormatOk
                    ? "border-[#FF5436]"
                    : "border-[#141833]/15"
                }`}
              />
            </div>

            <button
              type="submit"
              data-testid="request-magic-link-btn"
              disabled={loading}
              className="tango-btn-press w-full py-3.5 px-5 bg-[#141833] hover:bg-[#635BFF] disabled:opacity-60 text-white text-sm font-semibold rounded-full inline-flex items-center justify-center gap-2"
            >
              <span>
                {loading
                  ? isFr
                    ? "Envoi..."
                    : "Sending..."
                  : isFr
                    ? "Recevoir mon lien de connexion"
                    : "Send sign-in link"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}
      </div>

      {/* Instant Sandbox Shortcut */}
      <div className="tango-aurora-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-[#FFB067] shrink-0" />
          <span className="text-xs sm:text-sm text-white">
            {isFr
              ? "Curieux ? Testez le produit sans compte."
              : "Curious? Explore hands-on with no account."}
          </span>
        </div>
        <Link
          href={sandboxHref}
          data-testid="login-to-sandbox-link"
          className="px-3.5 py-1.5 rounded-full bg-white/12 hover:bg-white/20 text-xs font-mono text-[#6EE7B7] transition-colors"
        >
          {isFr ? "Sandbox 24h →" : "24h Sandbox →"}
        </Link>
      </div>
    </div>
  );
}
