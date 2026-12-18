import Link from "next/link";
import { getComposedRuntime } from "@/lib/server";
import { LemonwayWebKitCheckoutClient } from "@/components/LemonwayWebKitCheckoutClient";

export const dynamic = "force-dynamic";

export default async function LemonwayWebKitSandboxPage({
  searchParams,
}: {
  searchParams: Promise<{ moneyintoken?: string; lang?: string }>;
}) {
  const query = await searchParams;
  const locale: "fr" | "en" = query.lang === "en" ? "en" : "fr";
  const token = query.moneyintoken ?? "";
  const runtime = await getComposedRuntime();
  const session = token
    ? await runtime.lemonwayEmulator.getWebKitSession(token)
    : null;

  if (!session) {
    return (
      <div className="min-h-screen bg-[#0D1021] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white/8 border border-white/15 p-6 space-y-4 text-center">
          <p className="font-mono text-xs uppercase tracking-widest text-[#FF5A36]">
            LEMONWAY WEBKIT SANDBOX
          </p>
          <h1 className="font-serif text-2xl">
            {locale === "fr"
              ? "Jeton WebKit introuvable ou expiré"
              : "WebKit token not found or expired"}
          </h1>
          <p className="text-sm text-white/70">
            {locale === "fr"
              ? "Veuillez relancer l'initialisation du paiement depuis votre espace client Tango Séquestre."
              : "Please re-initiate payment checkout from your Tango Séquestre client workspace."}
          </p>
          <Link
            href="/"
            className="inline-block rounded-xl bg-[#FF5A36] px-4 py-2.5 text-sm font-medium text-white"
          >
            {locale === "fr" ? "Retour à l'accueil" : "Back to home"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <LemonwayWebKitCheckoutClient
      webKitToken={session.webKitToken}
      transactionId={session.transactionId}
      escrowAccountId={session.accountId}
      totalAmountCents={session.totalAmountCents}
      locale={locale}
    />
  );
}
