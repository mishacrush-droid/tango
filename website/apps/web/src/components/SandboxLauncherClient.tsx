"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCircle2, Lock, Sparkles, Users, Wallet } from "lucide-react";
import {
  BentoHoverCard,
  InlineToastBanner,
  RevealOnScroll,
  useToast,
} from "@/components/ui";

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
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-10">
      <RevealOnScroll className="max-w-3xl space-y-3">
        <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#635BFF]/12 text-[#4338CA] text-xs font-mono font-semibold uppercase">
          <Sparkles className="w-3.5 h-3.5" />
          {isFr ? "Sandbox Privé · 24h" : "Private 24h Sandbox"}
        </span>
        <h1 className="font-editorial text-4xl sm:text-6xl text-[#141833] leading-[1.06]">
          {isFr
            ? "Explorez Tango en direct, côté freelance et côté client."
            : "Test-drive Tango live, as both freelancer and client."}
        </h1>
      </RevealOnScroll>

      {error && (
        <InlineToastBanner
          tone="error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Main Midnight Aurora Launcher */}
        <div className="lg:col-span-7 tango-aurora-card p-7 sm:p-9 flex flex-col justify-between space-y-7">
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs uppercase tracking-wider text-[#FFB067]">
                Studio Moreau · Mode Test
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#10B981]/20 border border-[#10B981]/40 text-[#6EE7B7] font-mono text-[11px]">
                {isFr ? "Zéro CB requise" : "No card needed"}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  icon: Wallet,
                  titleFr: "Créer un séquestre",
                  titleEn: "Create Escrow",
                  subFr: "Acompte 30 % & jalons",
                  subEn: "30% acompte & splits",
                },
                {
                  icon: Users,
                  titleFr: "Portail Client",
                  titleEn: "Client Portal",
                  subFr: "Tester CB & SEPA",
                  subEn: "Test Card & SEPA",
                },
                {
                  icon: Sparkles,
                  titleFr: "Copilote IA",
                  titleEn: "AI Copilot",
                  subFr: "Contract Radar & PDF",
                  subEn: "Contract Radar & PDF",
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.titleEn}
                    className="p-4 rounded-2xl bg-white/[0.07] border border-white/12 space-y-2"
                  >
                    <Icon className="w-5 h-5 text-[#FFB067]" />
                    <div className="font-semibold text-sm text-white">
                      {isFr ? card.titleFr : card.titleEn}
                    </div>
                    <div className="text-xs text-[#C3CAE8]">
                      {isFr ? card.subFr : card.subEn}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 pt-2">
            <button
              type="button"
              data-testid="launch-sandbox-btn"
              disabled={launching}
              onClick={handleLaunchSandbox}
              className="tango-btn-press tango-btn-coral w-full py-4 px-6 disabled:opacity-60 text-sm font-semibold inline-flex items-center justify-center gap-2 !rounded-full"
            >
              <span>
                {launching
                  ? isFr
                    ? "Ouverture de votre Sandbox..."
                    : "Launching your Sandbox..."
                  : isFr
                    ? "Lancer mon espace Sandbox gratuit"
                    : "Launch my private Sandbox"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <p className="text-[11px] font-mono text-center text-[#A5AED0]">
              {isFr
                ? "Tenant isolé par navigateur · Purge automatique après 24h"
                : "Browser-isolated tenant · Auto-purged after 24h"}
            </p>
          </div>
        </div>

        {/* Side Visual Cards */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-5">
          <BentoHoverCard className="p-6 space-y-2.5">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#10B981] uppercase">
              <Lock className="w-3.5 h-3.5" />
              {isFr ? "100 % Isolé" : "100% Isolated"}
            </span>
            <h2 className="font-editorial text-2xl text-[#141833]">
              {isFr
                ? "Vos tests n'appartiennent qu'à vous"
                : "Your test session belongs strictly to you"}
            </h2>
            <p className="text-sm text-[#5E6687]">
              {isFr
                ? "Chaque clic crée un espace privé pré-chargé avec 6 missions réalistes."
                : "Every launch spins up a private tenant pre-loaded with 6 sample missions."}
            </p>
          </BentoHoverCard>

          <BentoHoverCard className="p-6 space-y-3 tango-surface-warm">
            <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-[#FF5436] uppercase">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isFr ? "Mission réelle à venir ?" : "Real client project soon?"}
            </span>
            <h2 className="font-editorial text-2xl text-[#141833]">
              {isFr ? "Rejoindre le pilote Tango" : "Join the Tango Pilot"}
            </h2>
            <Link
              href={isFr ? "/pilote" : "/en/pilot"}
              className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold uppercase text-[#141833] hover:text-[#FF5436]"
            >
              <span>
                {isFr ? "Réserver mon accès pilote" : "Apply for pilot access"}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </BentoHoverCard>
        </div>
      </div>
    </section>
  );
}
