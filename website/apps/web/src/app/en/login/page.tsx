import React from "react";
import type { Metadata } from "next";
import { getInitializedService } from "@/lib/server";
import { PublicShell } from "@/components/PublicShell";
import { LoginInteractive } from "@/components/LoginInteractive";

export const metadata: Metadata = {
  title: "Member Sign-In — Tango Séquestre",
  description:
    "Sign in to your Tango Séquestre workspace via a secure single-use email link.",
};

export default async function EnglishLoginPage({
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
    <PublicShell locale="en" currentPath="/en/login">
      <LoginInteractive
        defaultLocale="en"
        opsRedirectRequested={opsRedirectRequested}
        expiredLinkError={expiredLinkError}
      />
    </PublicShell>
  );
}
