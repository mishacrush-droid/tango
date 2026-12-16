import React from "react";
import Link from "next/link";
import { Globe, Lock, MailCheck, ShieldAlert } from "lucide-react";
import { TangoLoopMark } from "@tango/ui";
import {
  ClientGuestWorkspace,
  type ClientGuestBundle,
} from "../../../components/ClientGuestWorkspace";
import { getDomainService } from "../../../lib/server";

export const dynamic = "force-dynamic";

export default async function ClientGuestTokenPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  const initialLocale = sp.lang === "en" ? "en" : "fr";
  const isEn = initialLocale === "en";

  const domain = await getDomainService();

  try {
    const bundle = await domain.getSequestreDetailForClientToken(token);
    return (
      <ClientGuestWorkspace
        token={token}
        bundle={bundle as unknown as ClientGuestBundle}
        initialLocale={initialLocale}
      />
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : isEn
          ? "Invalid, revoked, or expired client invitation link."
          : "Lien client invalide, révoqué ou expiré.";

    return (
      <div className="min-h-screen flex flex-col bg-[#FAF6F0] text-[#1F2440]">
        <header className="bg-white/95 border-b border-[#1F2440]/15">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <TangoLoopMark variant="light" className="w-7 h-6" />
              <span className="font-editorial text-lg font-semibold">
                Tango Séquestre
              </span>
            </div>
            <Link
              href={`/s/${encodeURIComponent(token)}?lang=${isEn ? "fr" : "en"}`}
              className="inline-flex items-center gap-1.5 px-3 py-1 border border-[#1F2440]/25 hover:border-[#1F2440] text-xs font-mono uppercase rounded-sm"
            >
              <Globe className="w-3.5 h-3.5 text-[#E85D3D]" aria-hidden="true" />
              <span>{isEn ? "FR · Français" : "EN · English"}</span>
            </Link>
          </div>
        </header>

        <main
          id="main-content"
          className="flex-1 flex items-center justify-center p-6"
        >
          <div
            data-testid="invalid-client-token-box"
            className="max-w-xl w-full bg-white border-2 border-[#1F2440]/25 p-8 rounded-sm shadow-[0_6px_18px_-6px_rgba(31,36,64,0.08)] space-y-6"
          >
            <div className="flex items-start gap-3.5">
              <span className="w-10 h-10 rounded-sm bg-[#E85D3D]/12 border border-[#E85D3D]/40 text-[#E85D3D] inline-flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <span className="font-mono text-xs uppercase tracking-wider text-[#E85D3D] font-semibold">
                  {isEn
                    ? "Guest Link Verification · Token Security"
                    : "Vérification d'Accès Client · Sécurité Jeton"}
                </span>
                <h1 className="font-editorial text-3xl leading-tight">
                  {isEn
                    ? "This guest workspace link is expired or unrecognized"
                    : "Lien d'invitation client invalide ou expiré"}
                </h1>
              </div>
            </div>

            <div className="p-3.5 bg-[#FAF6F0] border border-[#E85D3D]/35 rounded-sm text-xs font-mono text-[#1F2440]">
              {message}
            </div>

            <div className="space-y-2.5 text-xs text-[#6B7290] leading-relaxed">
              <p className="flex items-start gap-2">
                <Lock className="w-4 h-4 text-[#1F2440] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {isEn
                    ? "For your security, Tango guest tokens are single-agreement secrets hashed with SHA-256 server-side and automatically rotated or expired."
                    : "Pour votre sécurité, les jetons d'accès invité Tango sont limités à une mission unique, hachés en SHA-256 côté serveur et à durée de validité contrôlée."}
                </span>
              </p>
              <p className="flex items-start gap-2">
                <MailCheck className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {isEn
                    ? "Any existing signed agreement or safeguarded milestone balance remains completely intact. Simply ask your freelancer contact to generate a fresh invitation link from their Tango workspace."
                    : "Vos accords déjà signés et les éventuels montants sécurisés restent intégralement intacts. Demandez simplement à votre interlocuteur freelance de générer un nouveau lien depuis son espace Tango."}
                </span>
              </p>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#1F2440]/10">
              <Link
                href={isEn ? "/en" : "/"}
                className="inline-block px-5 py-2.5 bg-[#1F2440] hover:bg-[#E85D3D] text-white text-xs font-mono uppercase rounded-sm transition-colors"
              >
                {isEn
                  ? "Return to Tango Home →"
                  : "Retour à l'accueil Tango →"}
              </Link>
              <Link
                href={isEn ? "/en/security" : "/securite"}
                className="text-xs font-mono text-[#6B7290] hover:text-[#1F2440] underline"
              >
                {isEn
                  ? "Learn about Séquestre security"
                  : "Architecture de sécurité Séquestre"}
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }
}
