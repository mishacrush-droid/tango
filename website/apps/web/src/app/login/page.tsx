import React from "react";
import type { Metadata } from "next";
import { getInitializedService } from "@/lib/server";
import { PublicShell } from "@/components/PublicShell";
import { LoginInteractive } from "@/components/LoginInteractive";

export const metadata: Metadata = {
  title: "Connexion Membres — Tango Séquestre",
  description:
    "Accédez à votre espace Tango Séquestre par lien de connexion sécurisé à usage unique.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  await getInitializedService();
  const resolvedParams = searchParams ? await searchParams : {};
  const opsParam = resolvedParams.ops;
  const errorParam = resolvedParams.error;
  const opsRedirectRequested =
    opsParam === "1" || (Array.isArray(opsParam) && opsParam.includes("1"));
  const expiredLinkError = errorParam === "expired_link";

  return (
    <PublicShell locale="fr" currentPath="/login">
      <LoginInteractive
        defaultLocale="fr"
        opsRedirectRequested={opsRedirectRequested}
        expiredLinkError={expiredLinkError}
      />
    </PublicShell>
  );
}
