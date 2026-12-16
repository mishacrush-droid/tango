"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { InlineToastBanner, useToast } from "@/components/ui";

export function SandboxLauncherClient({
  locale = "fr",
}: {
  locale?: "fr" | "en";
}) {
  const router = useRouter();
  const { error: toastError } = useToast();
  const isFr = locale === "fr";
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLaunchSandbox = async () => {
    setLaunching(true);
    setError(null);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start_sandbox",
          locale,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        redirectTo?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        const msg =
          data.error ??
          (isFr
            ? "Impossible d'initialiser l'espace Sandbox."
            : "Unable to initialize Sandbox workspace.");
        setError(msg);
        toastError(msg);
        return;
      }
      router.push(data.redirectTo ?? "/app");
      router.refresh();
    } catch {
      const msg = isFr
        ? "Erreur réseau lors du lancement du Sandbox."
        : "Network error while launching Sandbox.";
      setError(msg);
      toastError(msg);
    } finally {
      setLaunching(false);
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 space-y-10">
      <div className="max-w-3xl space-y-4">
        <div className="inline-flex items-center gap-2 px-3 py-1 bg-[#1F2440] text-[#FAF6F0] rounded-sm text-xs font-mono uppercase tracking-wider">
          <span className="w-2 h-2 rounded-full bg-[#E85D3D]" />
          <span>
            {isFr
              ? "Sandbox Interactif · Mode Test Isolé"
              : "Interactive Sandbox · Isolated Test Mode"}
          </span>
        </div>

        <h1 className="font-editorial text-4xl sm:text-5xl lg:text-6xl text-[#1F2440] leading-[1.08]">
          {isFr
            ? "Testez Tango Séquestre de bout en bout, côté freelance et côté client."
            : "Experience Tango Séquestre end-to-end, from both the freelancer and client side."}
        </h1>

        <p className="text-base sm:text-lg text-[#1F2440]/80 leading-relaxed">
          {isFr
            ? "En un clic, nous provisionnons un espace de travail Mode Test privé et isolé pendant 24 heures — pré-chargé avec des missions réalistes, des moyens de paiement de test et un portail client invité sans inscription."
            : "In one click, we provision a private 24-hour Test Mode workspace isolated exclusively to your browser—pre-loaded with sample agreements, test payment methods, and a passwordless guest client portal."}
        </p>
      </div>

      {error && (
        <InlineToastBanner
          tone="error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Main Launcher Card */}
        <div className="lg:col-span-7 bg-[#1F2440] text-[#FAF6F0] p-6 sm:p-8 rounded-sm flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <span className="font-mono text-xs uppercase tracking-widest text-[#F2B880]">
              {isFr
                ? "Espace Studio Moreau · Session Privée 24h"
                : "Studio Moreau Workspace · Private 24h Session"}
            </span>
            <h2 className="font-editorial text-3xl text-white">
              {isFr
                ? "Ce que vous pouvez essayer immédiatement"
                : "What you can test right now"}
            </h2>

            <ul className="space-y-3 text-sm text-[#FAF6F0]/90">
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-mono mt-0.5">01</span>
                <span>
                  {isFr
                    ? "Créer un accord de séquestre sur mesure (acompte 30 % + jalons 30/40/30 ou financement intégral) et générer le lien client invité."
                    : "Create a custom milestone agreement (30% acompte + 30/40/30 milestones or 100% upfront) and generate a secure guest client link."}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-mono mt-0.5">02</span>
                <span>
                  {isFr
                    ? "Ouvrir le portail Client Invité (/s/token), signer la version v1, régler par Carte ou Virement SEPA de test et approuver les livrables."
                    : "Open the Guest Client Portal (/s/token), accept version v1, fund with Test Cards or Test SEPA transfers, and approve deliverables."}
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="text-emerald-400 font-mono mt-0.5">03</span>
                <span>
                  {isFr
                    ? "Inspecter le grand livre comptable à partie double (Débits = Crédits), éditer une facture proforma et analyser un contrat via Contract Radar."
                    : "Inspect the balanced double-entry ledger (Debits = Credits), issue a proforma invoice, and scan clauses with Contract Radar."}
                </span>
              </li>
            </ul>
          </div>

          <div className="space-y-3 pt-2 border-t border-[#6B7290]/30">
            <button
              type="button"
              data-testid="launch-sandbox-btn"
              disabled={launching}
              onClick={handleLaunchSandbox}
              className="tango-btn-press w-full py-3.5 px-6 bg-[#E85D3D] hover:bg-[#d14e30] disabled:opacity-60 text-white text-xs sm:text-sm font-mono uppercase tracking-wider font-semibold rounded-sm transition-colors"
            >
              {launching
                ? isFr
                  ? "Création de votre espace Sandbox privé..."
                  : "Provisioning your private Sandbox workspace..."
                : isFr
                  ? "Lancer mon espace Sandbox gratuit →"
                  : "Launch my private Sandbox workspace →"}
            </button>
            <p className="text-[11px] font-mono text-[#A8ADC4]">
              {isFr
                ? "Aucune carte bancaire requise · Isolation complète entre visiteurs · Purge automatique après 24h."
                : "No credit card required · Strict per-visitor tenant isolation · Automatically purged after 24h."}
            </p>
          </div>
        </div>

        {/* Right Isolation & Pilot Path Column */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-6">
          <div className="bg-white border border-[#1F2440]/20 p-6 rounded-sm space-y-3">
            <span className="font-mono text-xs uppercase tracking-wider text-[#E85D3D]">
              {isFr ? "Confidentialité & Isolation" : "Privacy & Tenant Isolation"}
            </span>
            <h3 className="font-editorial text-2xl text-[#1F2440]">
              {isFr
                ? "Un bac à sable qui n'appartient qu'à votre session"
                : "A sandbox scoped strictly to your browser session"}
            </h3>
            <p className="text-sm text-[#1F2440]/80 leading-relaxed">
              {isFr
                ? "Contrairement aux démonstrations partagées, chaque session Sandbox crée un tenant dédié. Vos modifications, liens invités et réinitialisations n'affectent aucun autre visiteur."
                : "Unlike shared public demo accounts, every Sandbox launch provisions an isolated tenant. Your test projects, guest links, and resets are invisible to other visitors."}
            </p>
          </div>

          <div className="bg-[#FAF6F0] border border-[#1F2440]/20 p-6 rounded-sm space-y-3">
            <span className="font-mono text-xs uppercase tracking-wider text-[#6B7290]">
              {isFr ? "Prêt pour une vraie mission ?" : "Ready for a real client project?"}
            </span>
            <h3 className="font-editorial text-2xl text-[#1F2440]">
              {isFr
                ? "Rejoindre la cohorte pilote Tango"
                : "Join the Tango Pilot Cohort"}
            </h3>
            <p className="text-sm text-[#1F2440]/80 leading-relaxed">
              {isFr
                ? "Inscrivez votre studio ou activité indépendante pour bénéficier d'un accès prioritaire dès l'ouverture de votre vague d'accompagnement."
                : "Register your independent practice or studio for priority onboarding as we open upcoming pilot waves."}
            </p>
            <Link
              href={isFr ? "/pilote" : "/en/pilot"}
              className="inline-flex items-center text-xs font-mono uppercase tracking-wider font-semibold text-[#1F2440] hover:text-[#E85D3D] underline underline-offset-4 pt-1"
            >
              {isFr
                ? "Demander mon accès pilote →"
                : "Apply for pilot access →"}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
