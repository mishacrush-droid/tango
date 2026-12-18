import React from "react";
import Link from "next/link";
import { Globe, Lock, MailCheck, ShieldAlert } from "lucide-react";
import { TangoLogo } from "@tango/ui";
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
      <div className="min-h-screen flex flex-col bg-[#FFFDF9] text-[#141833]">
        <header className="tango-glass border-b border-[#141833]/10">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between">
            <TangoLogo variant="light" size="sm" />
            <Link
              href={`/s/${encodeURIComponent(token)}?lang=${isEn ? "fr" : "en"}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-[#141833]/15 hover:border-[#141833]/40 bg-white text-xs font-mono uppercase rounded-full"
            >
              <Globe className="w-3.5 h-3.5 text-[#635BFF]" aria-hidden="true" />
              <span>{isEn ? "FR" : "EN"}</span>
            </Link>
          </div>
        </header>

        <main
          id="main-content"
          className="flex-1 flex items-center justify-center p-6"
        >
          <div
            data-testid="invalid-client-token-box"
            className="max-w-xl w-full tango-bento-card p-8 space-y-6"
          >
            <div className="flex items-start gap-3.5">
              <span className="w-11 h-11 rounded-2xl bg-[#FF5436]/12 border border-[#FF5436]/35 text-[#FF5436] inline-flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <span className="font-mono text-xs uppercase tracking-wider text-[#FF5436] font-semibold">
                  {isEn
                    ? "Guest Link Verification"
                    : "Vérification d'Accès Client"}
                </span>
                <h1 className="font-editorial text-3xl leading-tight">
                  {isEn
                    ? "This guest link is expired or unrecognized"
                    : "Lien d'invitation client invalide ou expiré"}
                </h1>
              </div>
            </div>

            <div className="p-3.5 bg-[#FFF6ED] border border-[#FF5436]/30 rounded-2xl text-xs font-mono text-[#141833]">
              {message}
            </div>

            <div className="space-y-2.5 text-xs text-[#5E6687] leading-relaxed">
              <p className="flex items-start gap-2">
                <Lock className="w-4 h-4 text-[#635BFF] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {isEn
                    ? "Guest tokens are single-agreement secrets hashed with SHA-256 server-side."
                    : "Les jetons invité sont limités à une mission unique et hachés en SHA-256 côté serveur."}
                </span>
              </p>
              <p className="flex items-start gap-2">
                <MailCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {isEn
                    ? "Your signed agreements and safeguarded funds remain intact. Ask your freelancer to send a fresh invitation link."
                    : "Vos accords signés et montants sécurisés restent intacts. Demandez simplement un nouveau lien à votre freelance."}
                </span>
              </p>
            </div>

            <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#141833]/10">
              <Link
                href={isEn ? "/en" : "/"}
                className="inline-block px-5 py-2.5 bg-[#141833] hover:bg-[#FF5436] text-white text-xs font-mono uppercase rounded-full transition-colors"
              >
                {isEn
                  ? "Return to Tango Home →"
                  : "Retour à l'accueil Tango →"}
              </Link>
              <Link
                href={isEn ? "/en/security" : "/securite"}
                className="text-xs font-mono text-[#635BFF] hover:text-[#FF5436] underline"
              >
                {isEn ? "Security architecture" : "Architecture de sécurité"}
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }
}
