import Link from "next/link";
import { getComposedRuntime } from "@/lib/server";
import { LemonwayOnboardingPortalClient } from "@/components/LemonwayOnboardingPortalClient";

export const dynamic = "force-dynamic";

export default async function LemonwayOnboardingSandboxPage({
  searchParams,
}: {
  searchParams: Promise<{ onboardingId?: string }>;
}) {
  const query = await searchParams;
  const onboardingId = query.onboardingId ?? "";
  const runtime = await getComposedRuntime();
  const session = onboardingId
    ? await runtime.lemonwayEmulator.getHostedOnboardingSession(onboardingId)
    : null;

  if (!session) {
    return (
      <div className="min-h-screen bg-[#0D1021] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-white/8 border border-white/15 p-6 space-y-4 text-center">
          <p className="font-mono text-xs uppercase tracking-widest text-[#FF5A36]">
            LEMONWAY ONLINE ONBOARDING
          </p>
          <h1 className="font-serif text-2xl">
            Session d&apos;onboarding introuvable
          </h1>
          <Link
            href="/app/onboarding"
            className="inline-block rounded-xl bg-[#FF5A36] px-4 py-2.5 text-sm font-medium text-white"
          >
            Retour au profil professionnel
          </Link>
        </div>
      </div>
    );
  }

  return (
    <LemonwayOnboardingPortalClient
      onboardingId={session.onboardingId}
      accountId={session.accountId}
      companyName={session.companyName || "Activité Indépendante"}
      siret={session.siret || "89241130200018"}
      email={session.email}
    />
  );
}
