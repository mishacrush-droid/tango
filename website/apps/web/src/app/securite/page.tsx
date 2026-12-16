import type { Metadata } from "next";
import { PublicSecurityView } from "@/components/PublicMarketingContent";

export const metadata: Metadata = {
  title: "Sécurité, Architecture & Conformité — Tango Séquestre",
  description:
    "Architecture de défense en profondeur : grand livre à partie double immuable, webhooks signés HMAC-SHA256, protection RGPD et modèle de cantonnement PSP agréé UE.",
};

export default function SecuritePage() {
  return <PublicSecurityView locale="fr" />;
}
