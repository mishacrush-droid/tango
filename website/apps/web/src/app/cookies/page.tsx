import type { Metadata } from "next";
import { CookiePolicyView } from "@/components/LegalDocumentViews";

export const metadata: Metadata = {
  title: "Politique de cookies — Tango Séquestre",
  description:
    "Utilisation exclusive d'un cookie technique de session strictement nécessaire (HttpOnly, SameSite=Lax) sans traceur publicitaire tiers.",
};

export default function CookiesPage() {
  return <CookiePolicyView locale="fr" />;
}
