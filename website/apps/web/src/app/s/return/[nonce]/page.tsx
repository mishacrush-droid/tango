import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Globe,
  Lock,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  StatusBadge,
  TangoLogo,
} from "@tango/ui";
import { eq } from "drizzle-orm";
import { paymentIntents } from "@tango/db";
import { getStage2Service } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function HostedPaymentReturnPage({
  params,
  searchParams,
}: {
  params: Promise<{ nonce: string }>;
  searchParams: Promise<{ lang?: string; token?: string }>;
}) {
  const { nonce } = await params;
  const sp = await searchParams;
  const locale: "fr" | "en" = sp.lang === "en" ? "en" : "fr";
  const isEn = locale === "en";

  const safeClientToken =
    typeof sp.token === "string" && /^[A-Za-z0-9_-]{8,160}$/.test(sp.token)
      ? sp.token
      : null;

  const stage2 = await getStage2Service();

  let returnState: Awaited<
    ReturnType<typeof stage2.consumeHostedReturnNonceUxOnly>
  > | null = null;
  let errorMessage: string | null = null;

  try {
    returnState = await stage2.consumeHostedReturnNonceUxOnly(nonce);
    if (
      returnState &&
      returnState.intentStatus !== "SUCCEEDED" &&
      returnState.intentStatus !== "FAILED"
    ) {
      const [intentRow] = await stage2.runtime.db
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.id, returnState.intentId))
        .limit(1);
      // Authoritative Verify-by-Fetch against Lemonway GET /v2/moneyins (never trusts query params!)
      if (intentRow?.environmentMode === "sandbox") {
        await stage2.syncLemonwayFundingIntent({
          intentId: returnState.intentId,
        });
        returnState = await stage2.consumeHostedReturnNonceUxOnly(nonce);
      }
    }
  } catch (err) {
    errorMessage =
      err instanceof Error
        ? err.message
        : isEn
          ? "Invalid or expired payment return token."
          : "Jeton de retour invalide ou expiré.";
  }

  const isSettled =
    returnState?.intentStatus === "SUCCEEDED" ||
    returnState?.sequestreStatus === "FUNDED" ||
    returnState?.sequestreStatus === "COMPLETED";

  return (
    <div className="min-h-screen flex flex-col bg-[#FFFDF9] text-[#141833]">
      <header className="tango-glass border-b border-[#141833]/10">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 h-15 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <TangoLogo variant="light" size="sm" />
            <span className="hidden sm:inline-block font-mono text-[11px] uppercase px-2.5 py-0.5 bg-[#FFF6ED] border border-[#EFE7DA] rounded-full text-[#5E6687]">
              {isEn ? "Hosted Checkout Return" : "Retour Paiement Hébergé"}
            </span>
          </div>

          <Link
            href={`/s/return/${encodeURIComponent(nonce)}?lang=${
              isEn ? "fr" : "en"
            }${safeClientToken ? `&token=${encodeURIComponent(safeClientToken)}` : ""}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-[#141833]/15 hover:border-[#141833]/40 text-xs font-mono uppercase rounded-full transition-colors"
          >
            <Globe className="w-3.5 h-3.5 text-[#635BFF]" aria-hidden="true" />
            <span>{isEn ? "FR" : "EN"}</span>
          </Link>
        </div>
      </header>

      <main
        id="main-content"
        data-testid="hosted-return-ux-page"
        className="flex-1 flex items-center justify-center p-6"
      >
        <div className="max-w-2xl w-full tango-bento-card p-7 sm:p-9 space-y-6">
          <div className="flex items-start gap-3.5">
            {errorMessage ? (
              <span className="w-10 h-10 rounded-2xl bg-[#E85D3D]/12 border border-[#E85D3D]/40 text-[#E85D3D] inline-flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" aria-hidden="true" />
              </span>
            ) : (
              <span className="w-10 h-10 rounded-2xl bg-emerald-950/10 border border-emerald-700/30 text-emerald-900 inline-flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </span>
            )}
            <div className="space-y-1">
              <span className="font-mono text-xs uppercase tracking-widest text-[#E85D3D] font-semibold">
                {isEn
                  ? "Tango Séquestre · Hosted Return (UX Only)"
                  : "Tango Séquestre · Retour de Paiement Hébergé (UX Uniquement)"}
              </span>
              <h1 className="font-editorial text-3xl leading-tight">
                {errorMessage
                  ? isEn
                    ? "Return link expired or unrecognized"
                    : "Lien de retour expiré ou non reconnu"
                  : isSettled
                    ? isEn
                      ? "Return acknowledged — settlement confirmed"
                      : "Retour enregistré — règlement confirmé"
                    : isEn
                      ? "Return acknowledged — verifying settlement webhook"
                      : "Retour enregistré — vérification du règlement en cours"}
              </h1>
            </div>
          </div>

          {errorMessage ? (
            <div className="space-y-4">
              <div
                data-testid="hosted-return-error"
                className="p-4 bg-[#E85D3D]/10 border border-[#E85D3D] rounded-2xl text-xs font-mono text-[#1F2440]"
              >
                {errorMessage}
              </div>
              <p className="text-xs text-[#6B7290] leading-relaxed">
                {isEn
                  ? "For your protection, single-use checkout return nonces expire automatically and never affect your ledger or milestone balances. You can safely check your Séquestre status directly from your guest workspace link."
                  : "Pour votre protection, les jetons de retour de paiement sont à usage contrôlé, expirent automatiquement et ne modifient jamais les soldes comptables. Vous pouvez consulter l'état exact de votre séquestre directement depuis votre lien d'espace client."}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Live 3-Stage Verification Explainer (Redirect vs Webhook) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs font-mono">
                <div className="p-3 bg-emerald-950/5 border border-emerald-700/30 rounded-2xl space-y-1">
                  <div className="flex items-center gap-1.5 text-emerald-900 font-bold uppercase text-[11px]">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {isEn ? "1. Browser Return" : "1. Retour Navigateur"}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6B7290] font-sans leading-snug">
                    {isEn
                      ? "Informational redirect received (`uxOnly = true`)."
                      : "Redirection informative enregistrée (`uxOnly = true`)."}
                  </p>
                </div>

                <div
                  className={`p-3 border rounded-2xl space-y-1 ${
                    isSettled
                      ? "bg-emerald-950/5 border-emerald-700/30"
                      : "bg-[#FAF6F0] border-[#E85D3D]/40"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[#1F2440] font-bold uppercase text-[11px]">
                    {isSettled ? (
                      <CheckCircle2
                        className="w-3.5 h-3.5 text-emerald-800"
                        aria-hidden="true"
                      />
                    ) : (
                      <Clock
                        className="w-3.5 h-3.5 text-[#E85D3D]"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {isEn ? "2. Signed Webhook" : "2. Webhook PSP Signé"}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6B7290] font-sans leading-snug">
                    {isEn
                      ? "Cryptographic PSP confirmation is the sole settlement source."
                      : "Seul le webhook signé du PSP fait foi pour le règlement."}
                  </p>
                </div>

                <div
                  className={`p-3 border rounded-2xl space-y-1 ${
                    isSettled
                      ? "bg-emerald-950/5 border-emerald-700/30"
                      : "bg-[#FAF6F0] border-[#1F2440]/20"
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[#1F2440] font-bold uppercase text-[11px]">
                    <Lock className="w-3.5 h-3.5 text-[#1F2440]" aria-hidden="true" />
                    <span>
                      {isEn ? "3. Balanced Ledger" : "3. Partie Double"}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#6B7290] font-sans leading-snug">
                    {isEn
                      ? "Atomic debit/credit allocation to your milestones."
                      : "Affectation atomique débit/crédit sur vos jalons."}
                  </p>
                </div>
              </div>

              <div
                data-testid="hosted-return-truth-banner"
                className="p-4 bg-[#FAF6F0] border border-[#1F2440]/20 rounded-2xl text-xs font-mono space-y-2 leading-relaxed"
              >
                <div>
                  <strong>
                    {isEn ? "Integrity Guarantee:" : "Garantie d'intégrité :"}
                  </strong>{" "}
                  {isEn
                    ? "This browser return URL never marks a payment as settled by itself (`uxOnly = true`)."
                    : "Cette URL de retour navigateur ne valide jamais un paiement par elle-même (`uxOnly = true`)."}
                </div>
                <div className="text-[#6B7290]">
                  {isEn ? (
                    <>
                      Funds are marked as safeguarded exclusively upon receipt of
                      a <strong>verified, signed PSP webhook</strong> and atomic
                      double-entry ledger posting.
                    </>
                  ) : (
                    <>
                      Les fonds ne sont marqués comme sécurisés qu&apos;après
                      réception d&apos;un{" "}
                      <strong>webhook PSP signé et vérifié</strong> et
                      comptabilisation atomique en partie double.
                    </>
                  )}
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono tabular-nums bg-[#1F2440] text-[#FAF6F0] p-4 rounded-2xl">
                <div>
                  <dt className="text-[#F2B880] uppercase text-[10px]">
                    Intent ID
                  </dt>
                  <dd
                    data-testid="hosted-return-intent-id"
                    className="font-bold mt-0.5 break-all"
                  >
                    {returnState?.intentId}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#F2B880] uppercase text-[10px]">
                    {isEn ? "Intent Status" : "Statut Intent"}
                  </dt>
                  <dd
                    data-testid="hosted-return-intent-status"
                    className="font-bold mt-0.5 flex items-center gap-2"
                  >
                    <span>{returnState?.intentStatus}</span>
                    <StatusBadge
                      label={returnState?.intentStatus ?? "PENDING"}
                      tone={isSettled ? "success" : "warning"}
                    />
                  </dd>
                </div>
                <div>
                  <dt className="text-[#F2B880] uppercase text-[10px]">
                    {isEn ? "Séquestre ID" : "Séquestre"}
                  </dt>
                  <dd className="font-bold mt-0.5 break-all">
                    {returnState?.sequestreId}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#F2B880] uppercase text-[10px]">
                    {isEn ? "Séquestre Status" : "Statut Séquestre"}
                  </dt>
                  <dd
                    data-testid="hosted-return-sequestre-status"
                    className="font-bold mt-0.5"
                  >
                    {returnState?.sequestreStatus}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          <div className="pt-3 border-t border-[#1F2440]/15 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {safeClientToken && (
                <Link
                  href={`/s/${encodeURIComponent(safeClientToken)}?lang=${locale}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#E85D3D] hover:bg-[#d14e30] text-white text-xs font-mono uppercase rounded-2xl transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {isEn
                      ? "Back to My Séquestre Workspace"
                      : "Retourner à mon espace Séquestre"}
                  </span>
                </Link>
              )}
              <Link
                href={isEn ? "/en" : "/"}
                className="inline-block px-4 py-2.5 bg-[#1F2440] hover:bg-[#2a3156] text-white text-xs font-mono uppercase rounded-2xl transition-colors"
              >
                {isEn
                  ? "Return to Tango Home →"
                  : "Retour à l'accueil Tango →"}
              </Link>
            </div>
            <span className="text-[11px] font-mono text-[#6B7290]">
              {isEn
                ? "Truth source: Verified PSP Webhook"
                : "Source de vérité : Webhook PSP vérifié"}
            </span>
          </div>
        </div>
      </main>
    </div>
  );
}
